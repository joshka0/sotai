// Client acknowledgement cases of FAILURE-LIST.md. The client is the real web code
// (PrincipalWebsocketProvider, Y.Doc, trackServerAck) over a real WebSocket; the
// server is scripted (scripted.ts) so a case controls which reply arrives when.
// ADR 0034 contract: only a matching, accepted checkpoint of this socket confirms
// local work; a refusal is final for the socket; ordinary sync never confirms.
// Cases VF-35 to VF-43: reconnects, waits, typing, send failures, bad frames.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { snapshot, until, BASE_TEXT, type Client } from './scripted.ts';
import { awarenessFrame, checkpointAccepted, emptyVector, refusal, varUints, hex } from './wire.ts';
import { item, setupClient, fresh, open, viewerServer, request, ask, settles, fullVector, garbage } from './clientKit.ts';

setupClient();

item('VF-35', 'reconnecting as a viewer repeatedly never confirms the retained work', async () => {
  const script = await fresh(viewerServer);
  const client = await open(script);
  client.edit.delete(0, 9);

  for (let attempt = 1; attempt <= 3; attempt++) {
    void ask(client, 2_500);
    await delay(1_200);
    assert.equal(client.ack.isConfirmed(), false, `attempt ${attempt}: confirmed while a viewer`);
    assert.notEqual(client.ack.pendingSince(), null, `attempt ${attempt}: not pending`);

    if (attempt < 3) {
      script.conn.close();
      await until(() => script.conns.length === attempt + 1 && client.provider.synced, 10_000, `attempt ${attempt}: reconnect`);
    }
  }

  assert.equal(script.text, BASE_TEXT);
  assert.ok(!client.text.toString().startsWith('Quarterly'), 'the local copy lost its deletion');
});

item('VF-36', 'pending waits settle unsuccessfully on refusal and on disposal, and leave no timer behind', async () => {
  const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
  const live = new Set<unknown>();
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...rest: unknown[]) => {
    const handle: unknown = realSet(() => { live.delete(handle); fn(...rest); }, ms);

    if (ms === 60_000) live.add(handle);

    return handle;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((handle: Parameters<typeof clearTimeout>[0]) => { live.delete(handle); realClear(handle); }) as typeof clearTimeout;

  try {
    const script = await fresh();
    const a = await open(script);
    a.edit.append('Waiting for a refusal.\n');
    const started = Date.now();
    const refusedWait = a.ack.whenConfirmed(60_000);
    const id = await request(script.conn);
    script.conn.refuse(id);
    assert.equal(await settles(refusedWait, 2_500, 'refused wait'), false);
    assert.ok(Date.now() - started < 4_000, 'the wait lasted until its timeout');
    const b = await open(await fresh());
    b.edit.append('Waiting for disposal.\n');
    const disposedWait = b.ack.whenConfirmed(60_000);
    await delay(200);
    b.ack.dispose();
    assert.equal(await settles(disposedWait, 2_500, 'disposed wait'), false);
    assert.equal(live.size, 0, `${live.size} 60-second wait timers outlived their waits`);
  } finally {
    globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear;
  }
});

item('VF-37', 'steady typing on a writable socket keeps getting bounded confirmation and the oldest pending time advances', async () => {
  const script = await fresh(s => { s.autoAnswer = true; });
  const client = await open(script);
  const conn = script.conn;
  const t0 = Date.now();
  let worstAge = 0;

  for (let i = 0; Date.now() - t0 < 5_000; i++) {
    client.edit.append(`typing ${i}\n`);
    const since = client.ack.pendingSince();

    if (since !== null) worstAge = Math.max(worstAge, Date.now() - since);
    await delay(80);
  }

  assert.ok(conn.requests.length >= 3, `only ${conn.requests.length} checkpoint requests (type 4) in 5 s of typing`);
  assert.ok(worstAge < 3_500, `the oldest unconfirmed edit waited ${worstAge} ms while typing continued`);
  assert.equal(await settles(ask(client, 4_000), 5_000, 'final wait'), true);
});

item('VF-38', 'another editor\'s edits, and an untouched viewer session, create no pending work', async () => {
  for (const [label, setup] of [['writable', (_s: Script) => undefined], ['viewer', viewerServer]] as const) {
    const script = await fresh(setup);
    const client = await open(script);
    const conn = script.conn;
    let notified = 0;
    client.ack.subscribe(() => { notified += 1; });
    conn.broadcastEdit(t => t.insert(t.length, 'Added by another editor.\n'));
    conn.sendStep1();
    await until(() => client.text.toString().includes('another editor'), 3_000, `${label}: the remote edit must arrive`);
    await delay(1_500);
    assert.equal(client.ack.isConfirmed(), true, `${label}: remote edits or the viewer refusal made untouched work pending`);
    assert.equal(client.ack.pendingSince(), null, `${label}: pending time set without local work`);
    assert.equal(await settles(ask(client, 500), 2_000, `${label}: wait`), true);
  }
});

item('VF-39', 'a request whose send fails cannot be accepted later; a healthy request recovers the work', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  const ws = (client.provider as unknown as { ws: { send: (d: Uint8Array) => void } }).ws;
  const realSend = ws.send.bind(ws);
  const attempted: number[] = [];
  ws.send = (data: Uint8Array) => {
    const bytes = new Uint8Array(data);

    if (bytes[0] === 4 && bytes[1] === 0) { attempted.push(bytes[2]); throw new Error('send failed'); }

    realSend(data);
  };

  client.edit.append('Typed while the send path fails.\n');
  void ask(client, 3_000);
  await until(() => attempted.length > 0, 4_000, 'no checkpoint request was attempted');
  conn.accept(attempted[0], fullVector(script));
  await delay(600);
  assert.equal(client.ack.isConfirmed(), false, 'an acceptance for a request that never left confirmed the work');
  ws.send = realSend;
  void ask(client, 4_000);
  const id = await request(conn);
  conn.accept(id);
  await until(() => client.ack.isConfirmed(), 3_000, 'a healthy request must confirm the work');
});

item('VF-40', 'the client decodes hand-assembled ADR frames: acceptance [4,1,id,len,vector...] and refusal [4,2,id,0]', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  client.edit.append('Line for the wire check.\n');
  void ask(client, 5_000);
  const id = await request(conn);
  const vector = fullVector(script);
  assert.ok(vector.length < 128 && id < 128);
  conn.raw(Uint8Array.from([4, 1, id, vector.length, ...vector]));
  await until(() => client.ack.isConfirmed(), 3_000, 'the hand-assembled acceptance must confirm');
  client.edit.append('Second line.\n');
  const answer = ask(client, 8_000);
  const id2 = await request(conn, 2);
  assert.ok(id2 < 128);
  conn.raw(Uint8Array.from([4, 2, id2, 0]));
  assert.equal(await settles(answer, 2_500, 'refused wait'), false);
  assert.equal(client.ack.isConfirmed(), false);
  assert.equal(hex(refusal(id2)), `4,2,${id2},0`);
});

item('VF-41', 'truncated or invalid control frames from the server confirm nothing and do not break the socket', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  client.edit.append('Line guarded against bad frames.\n');
  client.edit.delete(0, 9);
  void ask(client, 8_000);
  const id = await request(conn);
  const v = fullVector(script);

  const bad: Uint8Array[] = [
    Uint8Array.from([4]), Uint8Array.from([4, 1]), Uint8Array.from([4, 1, 0x80]),
    varUints(4, 1, id), Uint8Array.from([4, 1, id, 3, ...garbage(3)]), Uint8Array.from([4, 1, id, 50, ...v]),
    Uint8Array.from([4, 1, 0, ...v]), varUints(4, 3, id), Uint8Array.from([4, 2]), Uint8Array.from([4, 2, id]),
    Uint8Array.from([4, 1, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f, v.length, ...v]),
  ];

  for (const frame of bad) conn.raw(frame);
  conn.sendStep1();
  await delay(1_000);
  assert.equal(client.ack.isConfirmed(), false, 'a malformed or invalid control frame confirmed work');
  assert.equal(client.provider.wsconnected, true, 'a malformed frame broke the socket');
  conn.accept(id, v);
  await until(() => client.ack.isConfirmed(), 3_000, 'a valid acceptance must still confirm afterwards');
});

item('VF-43', 'an older server that never answers control frames leaves pending work pending after a timeout', async () => {
  const script = await fresh();
  const client = await open(script);
  const conn = script.conn;
  client.edit.append('Typed against an older server.\n');
  client.edit.delete(0, 9);
  const answer = ask(client, 2_000);
  conn.sendStep1();
  assert.equal(await settles(answer, 4_000, 'wait'), false, 'ordinary Yjs replies substituted for acceptance');
  conn.sendStep1();
  await delay(500);
  assert.equal(client.ack.isConfirmed(), false);
  assert.notEqual(client.ack.pendingSince(), null);
  assert.ok(script.text.includes('Typed against an older server'), 'control: the older server did receive the edit through plain Yjs');
});

