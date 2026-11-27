// Server cases of FAILURE-LIST.md for wire validation and privacy (VF-40 to VF-46).
// Frame bytes come from ADR 0034. A case that sends a request for a reply is
// red on the old server because the old server never answers frame type 4.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import * as Y from 'yjs';
import {
  c,
  Wire,
  world,
  member,
  serverText,
  neverPersisted,
  checkpointRequest,
  checkpointAccepted,
  refusal,
  hex,
  varUints,
  stepOne,
  stepTwo,
  updateFrame,
  awarenessFrame,
  emptyVector,
  OP_ACCEPTED,
  OP_REFUSED,
  READ_ONLY,
  base,
} from './wire.ts';
import { item, setup } from './fixtures.ts';
import { REFUSED_FRAME, vectorOf, sameVector, refusedMutation } from './serverKit.ts';

setup();

item('VF-40', 'the server speaks the exact ADR bytes: [4,2,0,0], [4,2,1,0] and the canonical acceptance', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const v = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  assert.ok(
    v.frames.some((f) => hex(f.bytes) === REFUSED_FRAME),
    'the viewer must receive the exact bytes [4,2,0,0]',
  );
  const refused = await v.checkpoint(1);
  assert.equal(refused && hex(refused.bytes), '4,2,1,0');
  const e = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');

  for (const id of [1, Number.MAX_SAFE_INTEGER]) {
    const reply = await e.checkpoint(id);
    assert.ok(reply, `no reply to id ${id}`);
    assert.equal(reply.parsed.op, OP_ACCEPTED);
    assert.equal(reply.parsed.id, id, 'the server must echo the requested id');
    assert.equal(hex(reply.bytes), hex(checkpointAccepted(id, reply.parsed.vector!)), 'the acceptance is not the canonical encoding');
    assert.equal(reply.parsed.rest, 0, 'the acceptance carries bytes after the vector');
  }
});

const BAD_ID = (n: number) => {
  const e = varUints(4, 0);
  const out = [...e];
  let v = n;

  while (v > 127) {
    out.push(0x80 | (v % 128));
    v = Math.floor(v / 128);
  }

  out.push(v);

  return Uint8Array.from(out);
};

const MALFORMED: Array<[string, Uint8Array]> = [
  ['only the control type', Uint8Array.from([4])],
  ['request without an id', Uint8Array.from([4, 0])],
  ['request with id 0', Uint8Array.from([4, 0, 0])],
  ['request with a truncated varuint id', Uint8Array.from([4, 0, 0x80])],
  ['request with an unsafe id (2^53)', BAD_ID(2 ** 53)],
  ['unknown operation 9', Uint8Array.from([4, 9, 1])],
  ['refusal with an unknown reason', Uint8Array.from([4, 2, 1, 9])],
];

item('VF-41', 'malformed or invalid control frames from a client produce no acceptance and leave the server and other sockets working', async () => {
  const { admin, spaceId, pageId } = await world();
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const wires = [await Wire.synced(pageId, { cookie: editor.cookie }, 'editor'), await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer')];

  for (const wire of wires) {
    const from = wire.frames.length;

    for (const [, frame] of MALFORMED) wire.send(frame);
    await delay(1500);
    assert.equal(wire.accepted(from).length, 0, 'a malformed frame was accepted');
  }

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200, 'the server must survive malformed control frames');
  const fresh = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor after the malformed frames');
  assert.equal((await fresh.checkpoint(2))?.parsed.op, OP_ACCEPTED, 'control: a valid checkpoint is accepted after the malformed ones');
  const withId = await fresh.checkpoint(Number.MAX_SAFE_INTEGER);
  assert.equal(withId?.parsed.id, Number.MAX_SAFE_INTEGER, 'the largest safe id is valid');
});

item('VF-42', 'server-only control frames sent by a client change no state, rank or confirmation authority', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const control = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');
  const v = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  const from = v.frames.length;
  v.send(checkpointAccepted(1, Y.encodeStateVector(v.doc)));
  v.send(refusal(0));
  await delay(1200);
  assert.equal(v.accepted(from).length, 0, 'a client-supplied acceptance was echoed as authority');
  const reply = await v.checkpoint(6);
  assert.equal(reply && hex(reply.bytes), '4,2,6,0', 'the viewer must still be refused after forging an acceptance');
  const bad = c.marker('forged');
  v.send(updateFrame(v.edit((t) => t.insert(t.length, `\n\n${bad}\n`))));
  await neverPersisted({ admin, pageId, refusedMarker: bad, control, label: 'forged' });
  const e2 = control.frames.length;
  control.send(refusal(0));
  const ok = await control.checkpoint(8);
  assert.equal(ok?.parsed.op, OP_ACCEPTED, 'a forged refusal must not demote an editor');
  assert.equal(control.refusals(e2).filter((f) => f.parsed.id === 0).length, 0, 'the server echoed a client refusal');
});

item('VF-46', 'control frames hold only the opcode, id, reason or state vector: no user, title or text', async () => {
  const { admin, spaceId, pageId } = await world();
  const viewer = await member(admin, spaceId, 'viewer', 'viewer');
  const editor = await member(admin, spaceId, 'editor', 'editor');
  const frames: Array<ReturnType<Wire['control']>[number]> = [];
  const v = await Wire.synced(pageId, { cookie: viewer.cookie }, 'viewer');
  await v.checkpoint(1);
  const e = await Wire.synced(pageId, { cookie: editor.cookie }, 'editor');
  await e.checkpoint(2);

  for (const w of [v, e]) for (const f of w.control()) frames.push(f);
  assert.ok(frames.length >= 3, `expected the unsolicited and requested control frames; saw ${frames.length}`);
  const secrets = [viewer.id, editor.id, viewer.email, editor.email, admin.email, 'Budget review', 'Finance needs'];

  for (const f of frames) {
    const bytes = f.bytes;

    if (f.parsed.op === OP_REFUSED) assert.equal(hex(bytes), hex(refusal(f.parsed.id)), 'a refusal must be exactly opcode, id and reason');
    else {
      assert.equal(f.parsed.op, OP_ACCEPTED);
      assert.equal(hex(bytes), hex(checkpointAccepted(f.parsed.id, f.parsed.vector!)), 'an acceptance must be exactly opcode, id and vector');
    }

    const text = Buffer.from(bytes).toString('latin1');

    for (const s of secrets) assert.ok(!text.includes(s), `a control frame carries ${s}`);
  }
});
