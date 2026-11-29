// Client acknowledgement cases of FAILURE-LIST.md. The client is the real web code
// (PrincipalWebsocketProvider, Y.Doc, trackServerAck) over a real WebSocket; the
// server is scripted (scripted.ts) so a case controls which reply arrives when.
// ADR 0034 contract: only a matching, accepted checkpoint of this socket confirms
// local work; a refusal is final for the socket; ordinary sync never confirms.
// Cases VF-04 and VF-26 to VF-34: which replies may confirm work.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { snapshot, until, BASE_TEXT, type Client } from './scripted.ts';
import { awarenessFrame, checkpointAccepted, emptyVector, refusal, varUints, hex } from './wire.ts';
import { item, setupClient, fresh, open, viewerServer, request, ask, settles, fullVector, garbage } from './clientKit.ts';

setupClient();

item('VF-04', 'a restored disk snapshot stays unconfirmed and recoverable, loaded before or after the tracker exists', async () => {
  const changes: Array<[string, (t: Y.Text) => void, (text: string) => boolean]> = [
    ['pure deletion', t => t.delete(0, 9), text => !text.startsWith('Quarterly') && text.includes('budget')],
    ['insertion', t => t.insert(t.length, 'Appendix: refused addition.\n'), text => text.includes('refused addition')],
  ];

  for (const [kind, change, holds] of changes) for (const when of ['before', 'after'] as const) {
    const label = `${kind} loaded ${when} the tracker`;
    const script = await fresh(viewerServer);
    const snap = snapshot(script, change);
    const client = await open(script, when === 'before' ? { before: d => Y.applyUpdate(d, snap, 'disk') } : { after: d => Y.applyUpdate(d, snap, 'disk') });
    const answer = ask(client, 2_500);
    await delay(1_200);
    assert.equal(client.ack.isConfirmed(), false, `${label}: confirmed before any acceptance`);
    assert.equal(await answer, false, `${label}: the wait must end unsuccessfully`);
    assert.notEqual(client.ack.pendingSince(), null, `${label}: the work must stay pending`);
    assert.equal(script.text, BASE_TEXT, `${label}: the read-only server changed`);
    assert.ok(holds(client.text.toString()), `${label}: the local copy lost its change`);
  }
});

item('VF-26', 'a resync reply generated before a delete cannot confirm it; refusal then ends the wait', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  const stale = conn.step1Bytes();
  client.edit.delete(0, 9);
  const answer = ask(client);
  await delay(150);
  conn.raw(stale);
  await delay(500);
  assert.equal(client.ack.isConfirmed(), false, 'a stale resync reply confirmed the delete');
  const id = await request(conn);
  conn.raw(stale);
  conn.refuse(id);
  assert.equal(await settles(answer, 2_000, 'the wait after the refusal'), false);
  assert.equal(client.ack.isConfirmed(), false);
});

item('VF-27', 'initial sync, synced, resync and awareness frames cannot confirm pending local work', async () => {
  const script = await fresh();
  const snap = snapshot(script, t => { t.delete(0, 9); t.insert(t.length, 'Offline addition.\n'); });
  const client = await open(script, { before: d => Y.applyUpdate(d, snap, 'disk') });
  const conn = script.conn;
  await until(() => script.text.includes('Offline addition'), 5_000, 'the initial diff must reach the server');
  assert.equal(client.provider.synced, true);
  const other = new awarenessProtocol.Awareness(new Y.Doc());
  other.setLocalState({ user: { name: 'Editor Example' } });
  conn.raw(awarenessFrame(other));
  conn.sendStep1();
  await delay(700);
  conn.sendStep1();
  await delay(700);
  assert.equal(client.ack.isConfirmed(), false, 'ordinary sync confirmed the work the server already holds');
  assert.notEqual(client.ack.pendingSince(), null);
  assert.equal(await settles(ask(client, 1_000), 3_000, 'wait'), false);
});

item('VF-28', 'no checkpoint leaves before the initial client diff, and one follows it', async () => {
  const script = await fresh(s => { s.autoSync = false; });
  const snap = snapshot(script, t => t.delete(0, 9));
  const client = await open(script, { before: d => Y.applyUpdate(d, snap, 'disk'), sync: false });
  await until(() => script.conns.length === 1, 5_000, 'the client must connect');
  const conn = script.conn;
  const early = ask(client, 1_500);
  await delay(1_700);
  assert.equal(conn.requests.length, 0, 'a checkpoint request was sent before the initial sync completed');
  assert.equal(await early, false);
  assert.equal(client.ack.isConfirmed(), false);
  script.release(conn);
  await until(() => conn.stepTwoIndex() >= 0, 5_000, 'the client must send its initial diff');
  await until(() => client.provider.synced, 5_000, 'the first sync must complete');
  void ask(client, 4_000);
  await request(conn);
  assert.ok(conn.firstRequestIndex() > conn.stepTwoIndex(), 'the first checkpoint must follow the initial client diff');
});

item('VF-29', 'a matching acceptance with an insufficient vector cannot confirm missing insertions', async () => {
  for (const [kind, edit] of [['insertion', (c: Client) => c.edit.append('Added line.\n')], ['replacement', (c: Client) => c.edit.replace(0, 9, 'Annual')]] as const) {
    const script = await fresh();
    const client = await open(script);
    const conn = script.conn;
    edit(client);
    void ask(client, 4_000);
    const id = await request(conn);
    conn.raw(checkpointAccepted(id, emptyVector()));
    await delay(500);
    assert.equal(client.ack.isConfirmed(), false, `${kind}: an acceptance with an empty vector confirmed the work`);
    void ask(client, 4_000);
    const next = await request(conn, 2);
    conn.accept(next);
    await until(() => client.ack.isConfirmed(), 3_000, `${kind}: a full-vector acceptance must confirm`);
  }
});

item('VF-30', 'a checkpoint reply confirms only work captured by that checkpoint, never newer insertions, deletions or mixed updates', async () => {
  const newer: Array<[string, (c: Client) => void]> = [
    ['insertion', c => c.edit.append('Second line.\n')],
    ['deletion', c => c.edit.delete(0, 4)],
    ['mixed', c => c.edit.replace(2, 3, 'XYZ')],
  ];

  for (const [kind, later] of newer) {
    const script = await fresh();
    const client = await open(script);
    const conn = script.conn;
    client.edit.append('First line.\n');
    void ask(client, 4_000);
    const id = await request(conn);
    const captured = fullVector(script);
    later(client);
    await delay(300);
    conn.accept(id, captured);
    await delay(500);
    assert.equal(client.ack.isConfirmed(), false, `${kind}: the old checkpoint confirmed a newer change`);
    assert.notEqual(client.ack.pendingSince(), null, `${kind}: the newer change must stay pending`);
    void ask(client, 4_000);
    const next = await request(conn, 2);
    conn.accept(next);
    await until(() => client.ack.isConfirmed(), 3_000, `${kind}: the second checkpoint must confirm everything`);
  }
});

item('VF-31', 'unknown, duplicate and zero-id acceptances confirm nothing', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  client.edit.append('Line one.\n');
  void ask(client, 6_000);
  const id = await request(conn);
  const v = fullVector(script);

  for (const bogus of [0, id + 100, 99_999]) conn.accept(bogus, v);
  await delay(600);
  assert.equal(client.ack.isConfirmed(), false, 'an acceptance for an unknown or zero id confirmed work');
  conn.accept(id, v);
  await until(() => client.ack.isConfirmed(), 3_000, 'the matching acceptance must confirm (control)');
  client.edit.append('Line two.\n');
  void ask(client, 6_000);
  const next = await request(conn, 2);
  assert.notEqual(next, id, 'ids must not repeat');
  conn.accept(id, fullVector(script));
  await delay(600);
  assert.equal(client.ack.isConfirmed(), false, 'a duplicate acceptance confirmed newer work');
  conn.accept(next);
  await until(() => client.ack.isConfirmed(), 3_000, 'the fresh acceptance must confirm');
});

item('VF-32', 'a closed socket\'s late reply cannot confirm work on its successor; ids are not reused', async () => {
  const script = await fresh();
  const client = await open(script);
  const first = script.conn;
  client.edit.append('Typed before the drop.\n');
  client.edit.delete(0, 9);
  void ask(client, 6_000);
  const id1 = await request(first);
  const v = fullVector(script);
  first.close();
  await until(() => script.conns.length === 2 && client.provider.synced, 10_000, 'the client must reconnect and sync');
  const second = script.conn;
  second.accept(id1, v);
  second.sendStep1();
  await delay(1_000);
  assert.equal(client.ack.isConfirmed(), false, 'the old socket\'s checkpoint or ordinary sync confirmed work on the new socket');
  void ask(client, 6_000);
  const id2 = await request(second);
  assert.notEqual(id2, id1, 'a request id was reused across sockets');
  second.accept(id2);
  await until(() => client.ack.isConfirmed(), 3_000, 'the new socket must confirm its own checkpoint');
});

item('VF-33', 'after a valid refusal, ordinary sync and a matching acceptance neither erase it nor confirm the work', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  client.edit.append('Refused line.\n');
  client.edit.delete(0, 9);
  const answer = ask(client, 8_000);
  const id = await request(conn);
  conn.refuse(id);
  assert.equal(await settles(answer, 2_000, 'the wait after the refusal'), false);
  conn.sendStep1();
  conn.accept(id, fullVector(script));
  await delay(800);
  assert.equal(client.ack.isConfirmed(), false, 'sync and an acceptance erased the refusal');
  assert.notEqual(client.ack.pendingSince(), null);
  assert.equal(await settles(ask(client, 800), 3_000, 'later wait'), false);
});

item('VF-34', 'regained edit access on the old socket cannot confirm dropped work; a fresh socket, resent diff and acceptance can', async () => {
  const script = await fresh(s => { s.writable = false; });
  const client = await open(script);
  const first = script.conn;
  client.edit.append('Dropped while a viewer.\n');
  client.edit.delete(0, 9);
  void ask(client, 5_000);
  const id = await request(first);
  first.refuse(id);
  await delay(300);
  script.writable = true;
  first.writable = true;
  void ask(client, 5_000);
  const again = await request(first, 2);
  first.accept(again);
  await delay(800);
  assert.equal(client.ack.isConfirmed(), false, 'edit access regained on the old socket confirmed dropped work');
  assert.equal(script.text, BASE_TEXT, 'the dropped update must not have reached the room');
  first.close();
  await until(() => script.conns.length === 2 && client.provider.synced, 10_000, 'the client must reconnect');
  await until(() => script.text.includes('Dropped while a viewer'), 5_000, 'the fresh socket must resend the diff');
  void ask(client, 5_000);
  const fresh3 = await request(script.conn);
  script.conn.accept(fresh3);
  await until(() => client.ack.isConfirmed(), 3_000, 'the fresh socket acceptance must confirm');
});

