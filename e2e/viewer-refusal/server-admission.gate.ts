// Server cases of FAILURE-LIST.md: the real server, real sockets and real Postgres.
// Frame bytes come from ADR 0034. A case that sends a request for a reply is
// red on the old server because the old server never answers frame type 4.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import * as Y from 'yjs';
import { c, Wire, world, member, serverText, neverPersisted, checkpointRequest, checkpointAccepted, refusal, hex, varUints,
  stepOne, stepTwo, updateFrame, awarenessFrame, emptyVector, OP_ACCEPTED, OP_REFUSED, READ_ONLY, base } from './wire.ts';
import { item, setup } from './fixtures.ts';
import { REFUSED_FRAME, vectorOf, sameVector, refusedMutation } from './serverKit.ts';

setup();

item('VF-12', 'a read-only admission sends the refusal [4,2,0,0] before any Yjs sync frame and stays readable', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const wire = await Wire.open(pageId, { cookie: viewer.cookie }, 'viewer');
  wire.send(stepOne(wire.doc));
  await wire.until(() => wire.frames.some(f => f.parsed.kind === 'sync' && f.parsed.sub === 1), 10_000, 'a viewer must still receive the page (sync step 2)');
  const firstRefusal = wire.frames.findIndex(f => f.parsed.kind === 'control' && f.parsed.op === OP_REFUSED);
  const firstSync = wire.frames.findIndex(f => f.parsed.kind === 'sync');
  assert.ok(firstRefusal >= 0, `no refusal frame reached the viewer; its first frames were ${wire.frames.slice(0, 4).map(f => `[${hex(f.bytes).slice(0, 20)}]`).join(' ')}`);
  assert.ok(firstRefusal < firstSync, 'the refusal must come before the first sync frame');
  assert.equal(hex(wire.frames[firstRefusal].bytes), REFUSED_FRAME);
  wire.applyServerState();
  assert.ok(wire.text.includes('Finance needs the revised travel numbers'), 'the viewer must read the page text');
});

item('VF-13', 'a viewer sync step 2 with a real change is refused and reaches neither the room, a reader nor the page row', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const reader = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor reader');
  const wire = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  const bad = c.marker('step2');
  await refusedMutation(wire, stepTwo, bad, 'sync step 2');
  await delay(800);
  reader.applyServerState();
  assert.ok(!reader.text.includes(bad), 'the refused step 2 was broadcast to another reader');
  const fresh = await Wire.synced(pageId, { cookie: admin.cookie }, 'fresh reader');
  assert.ok(!fresh.text.includes(bad), 'the refused step 2 changed the live room');
  await neverPersisted({ admin, pageId, refusedMarker: bad, control: reader, label: 'step2' });
});

item('VF-14', 'a viewer update frame with a real change is refused and neither applied nor broadcast', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const reader = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor reader');
  const wire = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  const bad = c.marker('update');
  const from = wire.frames.length;
  const update = wire.edit(t => t.insert(t.length, `\n\n${bad}\n`));
  wire.send(updateFrame(update));
  await wire.waitControl(p => p.op === OP_REFUSED && p.id === 0, from, 5_000, 'no refusal after the dropped update frame');
  await delay(800);
  reader.applyServerState();
  assert.ok(!reader.text.includes(bad), 'the refused update was broadcast');
  await neverPersisted({ admin, pageId, refusedMarker: bad, control: reader, label: 'update' });
});

item('VF-15', 'an editor demoted while connected is told, and its later updates are refused and not applied', async () => {
  const { admin, spaceId, pageId } = await world();
  const demoted = await member(admin, spaceId, 'editor', 'demoted');
  const other = await member(admin, spaceId, 'editor', 'other');
  const control = await Wire.synced(pageId, { cookie: other.cookie }, 'other editor');
  const wire = await Wire.synced(pageId, { cookie: demoted.cookie }, 'demoted editor');
  assert.equal(wire.refusals().length, 0, 'an editor must not be refused before the demotion');
  await c.grant(admin.cookie, spaceId, `user/${demoted.id}`, 'viewer');
  await wire.waitControl(p => p.op === OP_REFUSED && p.id === 0, 0, 8_000, 'the live connection was not told that it lost edit access');
  const bad = c.marker('demoted');
  await refusedMutation(wire, d => updateFrame(Y.encodeStateAsUpdate(d)), bad, 'update after demotion');
  await neverPersisted({ admin, pageId, refusedMarker: bad, control, label: 'demoted' });
});

item('VF-16', 'a checkpoint request from a read-only connection gets exactly [4,2,7,0] and no acceptance', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const wire = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  const from = wire.frames.length;
  wire.send(checkpointRequest(7));
  await wire.waitControl(p => p.id === 7, from, 5_000, 'no reply to checkpoint 7');
  await delay(1500);
  const replies = wire.control(from).filter(f => f.parsed.id === 7);
  assert.deepEqual(replies.map(f => hex(f.bytes)), ['4,2,7,0']);
  assert.equal(wire.accepted(from).length, 0, 'a read-only connection received an acceptance');
});

item('VF-17', 'one valid checkpoint request yields exactly one control response, for editors, viewers and share viewers alike', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const link = await c.link(admin.cookie, pageId);

  const cases: Array<[string, Wire, number]> = [
    ['editor', await Wire.synced(pageId, { cookie: editor.cookie }, 'editor'), OP_ACCEPTED],
    ['viewer', await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer'), OP_REFUSED],
    ['share viewer', await Wire.synced(pageId, { share: link.token }, 'share viewer'), OP_REFUSED],
  ];

  for (const [label, wire, op] of cases) {
    const from = wire.frames.length;
    wire.send(checkpointRequest(3));
    await wire.waitControl(p => p.id === 3, from, 5_000, `${label}: no reply to checkpoint 3`);
    await delay(1200);
    const replies = wire.control(from).filter(f => f.parsed.id === 3);
    assert.equal(replies.length, 1, `${label}: ${replies.length} replies to one request`);
    assert.equal(replies[0].parsed.op, op, `${label}: wrong reply kind`);
    assert.ok(wire.open, `${label}: the connection must stay open`);
  }
});

item('VF-18', 'editors and administrators apply updates and get a matching acceptance with the actual room vector', async () => {
  const { admin, spaceId, pageId } = await world();
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const manager = await member(admin, spaceId, 'manager', 'manager');
  let id = 10;

  for (const [label, cookie] of [['editor', editor.cookie], ['space manager', manager.cookie], ['instance administrator', admin.cookie]] as const) {
    const wire = await Wire.synced(pageId, { cookie }, label);
    const good = c.marker(`ok-${label.replace(/ /g, '')}`);
    wire.send(updateFrame(wire.edit(t => t.insert(t.length, `\n\n${good}\n`))));
    await c.until(async () => (await c.persistence(admin.cookie, pageId, good)).row, 20_000, `${label}: the accepted update must be persisted`);
    id += 1;
    const reply = await wire.checkpoint(id);
    assert.ok(reply, `${label}: no reply to checkpoint ${id}`);
    assert.equal(reply.parsed.op, OP_ACCEPTED, `${label}: the checkpoint must be accepted`);
    assert.equal(reply.parsed.id, id);
    const reader = await Wire.synced(pageId, { cookie: admin.cookie }, `${label}: reader`);
    assert.ok(sameVector(vectorOf(reply.parsed.vector!), vectorOf(Y.encodeStateVector(reader.doc))), `${label}: the accepted vector is not the room's state vector`);
    assert.ok((vectorOf(reply.parsed.vector!).get(wire.doc.clientID) ?? 0) > 0, `${label}: the vector must cover the update this client sent`);
  }
});

item('VF-19', 'a commenter gets the same read-only refusal for body updates and still comments', async () => {
  const { admin, spaceId, pageId } = await world();
  const commenter = await member(admin, spaceId, 'commenter', 'commenter');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const control = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');
  const wire = await Wire.synced(pageId, { cookie: commenter.cookie }, 'commenter');
  const bad = c.marker('commenter');
  await refusedMutation(wire, d => updateFrame(Y.encodeStateAsUpdate(d)), bad, 'commenter update');
  const reply = await wire.checkpoint(4);
  assert.deepEqual(reply && hex(reply.bytes), '4,2,4,0', 'the commenter checkpoint must be refused like a viewer');
  await neverPersisted({ admin, pageId, refusedMarker: bad, control, label: 'commenter' });

  const thread = await c.http(`/api/pages/${pageId}/comment-threads`, 'POST', {
    anchor: { start: { tname: 'content', assoc: 0 }, end: { tname: 'content', assoc: -1 } }, quote: 'Finance needs the revised travel numbers', body: 'Please confirm the dates.' }, { cookie: commenter.cookie });

  assert.ok(thread.status >= 200 && thread.status < 300, `a commenter must still comment (${thread.status} ${thread.text})`);
});

item('VF-20', 'a read-only share connection gets the refusal, cannot mutate, and cannot read a sibling page', async () => {
  const { admin, spaceId, pageId } = await world();
  const sibling = await c.page(admin.cookie, spaceId, 'Sibling');
  const link = await c.link(admin.cookie, pageId);
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const control = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');
  const wire = await Wire.synced(pageId, { share: link.token }, 'share viewer');
  assert.ok(wire.text.includes('Finance needs the revised travel numbers'), 'the share viewer must read its page');
  const other = await Wire.dial(sibling, { share: link.token });
  assert.ok(other.status >= 400 && other.status < 500, `the share link must not open a sibling page (got ${other.status})`);
  const bad = c.marker('share');
  await refusedMutation(wire, d => updateFrame(Y.encodeStateAsUpdate(d)), bad, 'share update');
  await neverPersisted({ admin, pageId, refusedMarker: bad, control, label: 'share' });
});

item('VF-21', 'a public visitor gets the refusal and page content only: no awareness passes in either direction', async () => {
  const { admin, spaceId, pageId } = await world();
  c.ok(await c.http(`/api/nodes/${spaceId}/publication`, 'PUT', undefined, { cookie: admin.cookie }), 'publish the space');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const visitor = await Wire.synced(pageId, {}, 'public visitor');
  const signedInViewer = await Wire.synced(pageId, { cookie: viewer.cookie }, 'signed-in viewer');
  const ed = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');
  assert.ok(visitor.text.includes('Finance needs the revised travel numbers'), 'the visitor must read the public page');
  ed.awareness.setLocalState({ user: { name: 'Editor Example', color: '#d9480f' } });
  visitor.awareness.setLocalState({ user: { name: 'Visitor Example', color: '#1971c2' } });
  visitor.send(awarenessFrame(visitor.awareness));
  ed.send(awarenessFrame(ed.awareness));
  await delay(2500);
  signedInViewer.applyServerState();
  assert.ok(signedInViewer.awareness.getStates().has(ed.doc.clientID), 'control: a signed-in viewer must receive the editor awareness');
  ed.applyServerState();
  assert.ok(!ed.awareness.getStates().has(visitor.doc.clientID), 'the visitor awareness reached the editor');
  assert.equal(visitor.frames.filter(f => f.parsed.kind === 'awareness').length, 0, 'awareness reached the public visitor');
  assert.ok(visitor.refusals().length >= 1, 'the public visitor must receive the read-only control frame');
  assert.deepEqual(visitor.control().map(f => hex(f.bytes)).filter(h => h !== REFUSED_FRAME), [], 'a public visitor may receive only the read-only refusal');
});

item('VF-22', 'access-ended, hidden and unknown rooms keep their rejection and never answer a checkpoint', async () => {
  const { admin, spaceId, pageId } = await world();
  const outsider = await member(admin, spaceId, undefined, 'outsider');
  const revoked = await member(admin, spaceId, 'editor', 'revoked');
  const hidden = await member(admin, spaceId, 'editor', 'hidden');
  const denied = await Wire.dial(pageId, { cookie: outsider.cookie });
  assert.ok(denied.status >= 400 && denied.status < 500, `an outsider must not open a socket (got ${denied.status})`);
  const live = await Wire.synced(pageId, { cookie: revoked.cookie }, 'editor before revoke');
  await c.revoke(admin.cookie, spaceId, `user/${revoked.id}`);
  await live.until(() => live.closed, 6_000, 'the revoked socket must close');
  assert.equal(live.closeCode, 4403);
  assert.equal(live.accepted().length, 0, 'a revoked connection received an acceptance');
  await c.restrict(admin.cookie, pageId);
  const hiddenDial = await Wire.dial(pageId, { cookie: hidden.cookie });
  assert.ok(hiddenDial.status >= 400 && hiddenDial.status < 500, `a restricted page must stay hidden (got ${hiddenDial.status})`);
  const unknown = await Wire.dial('01J00000000000000000000000', { cookie: admin.cookie });
  assert.equal(unknown.status, 404);

  for (const w of [denied, hiddenDial, unknown]) assert.equal(w.frames.length, 0, 'a denied room sent frames');
});

item('VF-23', 'a read-only refusal keeps the connection and principal; the 4409 mismatch close stays and carries no control frame', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const wire = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  await refusedMutation(wire, d => updateFrame(Y.encodeStateAsUpdate(d)), c.marker('principal'), 'viewer update');
  await delay(1500);
  assert.equal(wire.closed, false, 'a read-only refusal must not close the connection');
  const reply = await wire.checkpoint(5);
  assert.equal(reply && hex(reply.bytes), '4,2,5,0', 'the same principal must keep getting refusals on its open socket');
  const mismatch = await Wire.dial(pageId, { cookie: viewer.cookie, principal: 'user:00000000-0000-4000-8000-000000000000' });
  await mismatch.until(() => mismatch.closed, 6_000, 'a principal mismatch must close the socket');
  assert.equal(mismatch.closeCode, 4409);
  assert.equal(mismatch.control().length, 0, 'a mismatched principal received a control frame');
});

item('VF-24', 'an update admitted before a demotion persists; one sent after it is refused and does not land', async () => {
  const { admin, spaceId, pageId } = await world();
  const demoted = await member(admin, spaceId, 'editor', 'demoted');
  const other = await member(admin, spaceId, 'editor', 'other');
  const control = await Wire.synced(pageId, { cookie: other.cookie }, 'other editor');
  const wire = await Wire.synced(pageId, { cookie: demoted.cookie }, 'demoted editor');
  const kept = c.marker('admitted');
  wire.send(updateFrame(wire.edit(t => t.insert(t.length, `\n\n${kept}\n`))));
  await c.until(async () => (await c.persistence(admin.cookie, pageId, kept)).row, 20_000, 'the admitted update must persist');
  await c.grant(admin.cookie, spaceId, `user/${demoted.id}`, 'viewer');
  await delay(c.CLOSE_MS);
  const lost = c.marker('after-demotion');
  const from = wire.frames.length;
  wire.send(updateFrame(wire.edit(t => t.insert(t.length, `\n\n${lost}\n`))));
  await neverPersisted({ admin, pageId, refusedMarker: lost, control, label: 'after-demotion' });
  assert.ok((await c.persistence(admin.cookie, pageId, kept)).row, 'the earlier admitted update disappeared');
  assert.ok(wire.refusals(from).length >= 1, 'the update sent after the demotion was dropped without a refusal');
});

item('VF-25', 'no acceptance for a missing room or after a failed dispatch; a healthy connection is accepted', async () => {
  const { admin, spaceId, pageId } = await world();
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const healthy = await Wire.synced(pageId, { cookie: editor.cookie }, 'healthy editor');
  const ok = await healthy.checkpoint(1);
  assert.equal(ok?.parsed.op, OP_ACCEPTED, 'control: a healthy writable connection must be accepted');
  const broken = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor that sends a broken update');
  broken.send(Uint8Array.from([0, 2, 9, 255, 255]));
  await delay(300);
  const from = broken.frames.length;
  broken.send(checkpointRequest(9));
  await delay(2500);
  assert.equal(broken.accepted(from).filter(f => f.parsed.id === 9).length, 0, 'an acceptance followed a failed dispatch');
  const missing = await Wire.dial('01J00000000000000000000000', { cookie: editor.cookie });
  assert.equal(missing.status, 404);
  assert.equal(missing.frames.length, 0);
});
