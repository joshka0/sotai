import { defineDriver, run, stateCheck } from '@firfi/quint-connect';
import { z } from 'zod';
import * as Y from 'yjs';
import { initialFlushState } from '../../web/src/app/offline/flushActor.pure.ts';
import { startFlushActor } from '../../web/src/app/offline/flushActor.ts';
import { startClosingCopy } from '../../web/src/app/offline/closingCopy.ts';
import { resolve } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';

// Replays Quint traces through the production pure step AND the production actor shell
// (Effect queue + fiber). A closing-session instance (EF01_close*) starts the actor through
// `startClosingCopy`, the wiring that collabOffline.ts uses, and types into a real Y.Doc.
// Only the socket, the server, and the disk are simulated:
//  - every message goes to the real `send` when the model delivers it, and the driver waits until the
//    fiber blocks again (the model's `drain`). A message waits in the real queue only while a storage
//    effect runs, as in the model;
//  - a storage effect stays pending until the matching Done or Failure action settles it.
const names = [
  'init', 'ConnectWritable', 'ConnectViewer', 'Downgrade', 'SendUpdate', 'SendProbe', 'ProcessUpdate', 'ProcessProbe',
  'Unsolicited', 'ReceiveStep1', 'ReceiveStep2', 'DeliverStep1', 'DeliverStep2', 'PeerFrames', 'Disconnect', 'StatusCallback',
  'Settle', 'Abort', 'GiveUp', 'Close', 'Crash', 'ClearDone', 'ClearFailure', 'WriteDone', 'WriteFailure',
  'CleanDone', 'CleanFailure', 'Idle',
];
const schema = Object.fromEntries(names.map(name => [name, {}]));
schema.LocalMixed = { coalesce: z.boolean() };
for (const [name, picks] of Object.entries({ ...schema })) schema['W' + name] = picks;
schema.initWitness = {};
const traceDir = await mkdtemp(resolve(tmpdir(), 'finch-ef01-replay-'));

const number = (_key, value) => typeof value === 'bigint' ? Number(value) : value;
const idle = async () => { for (let i = 0; i < 4; i++) await new Promise(tick => setImmediate(tick)); };
const deletionsOf = ds => [...ds].map(n => ({ client: 1, clock: n - 1, len: 1 }));

const closingRun = (process.env.FINCH_MAIN ?? '').startsWith('EF01_close') || process.env.FINCH_TRACE_TEST === 'close';
// The overflow model has a mailbox of two; the real one holds 256. The replay gives the real actor the model's size.
const overflowRun = (process.env.FINCH_MAIN ?? '').startsWith('EF01_overflow') || process.env.FINCH_TRACE_TEST === 'overflow';
const MODEL_MAILBOX = 2;

const driver = defineDriver(schema, () => {
  let doc, closing, closeSent, actor, epoch, connected, role, seq, clock, ds, serverClock, serverDs, sentSeq, out, replies, pending, at, ops, disk, snap;
  const snapshot = () => ({ vector: [{ client: 1, clock }], deletions: deletionsOf(ds), at });
  const operation = kind => new Promise((done, fail) => { ops[kind] = { done, fail }; });
  const storage = () => ({
    clearCopy: () => operation('clear'),
    writeCopy: () => { snap = { clock, ds: new Set(ds) }; return operation('write'); },
    markClean: () => operation('clean'),
    probe: () => {},
  });
  const start = () => { actor = startFlushActor(initialFlushState(snapshot()), storage(), () => {}, overflowRun ? MODEL_MAILBOX : undefined); };
  // The session closed with the server holding everything: the actor clears at once (`settled` is its first message).
  const startClosing = () => {
    doc = new Y.Doc();
    closing = startClosingCopy({
      doc, isLocalEdit: origin => origin === 'typed', dirty: true,
      storage: { ...storage(), clear: () => operation('clear'), write: () => { snap = { clock, ds: new Set(ds) }; return operation('write'); }, markClean: () => operation('clean'), release: async () => {} },
    });
    closing.done.catch(() => {});
    actor = closing.actor;
  };
  // The model's peer frame is a no-op for the actor; the real actor never sees it.
  // After `close` the caller has stopped its listeners (flushDirtyDoc): nothing but `close` reaches the actor.
  const deliver = async message => { if (message.type !== 'peer' && !(closeSent && message.type !== 'close')) actor.send(message); await idle(); };
  const connect = writable => {
    epoch++; connected = true; role[epoch] = writable; sentSeq = 0;
    return deliver({ type: 'status', connected: true, generation: epoch, snapshot: snapshot() });
  };
  const settle = async (kind, ok, effect) => {
    const op = ops[kind];
    if (!op) throw new Error(`no ${kind} effect is running`);
    delete ops[kind];
    if (ok) { effect?.(); op.done(); } else op.fail(new Error(`${kind} failed`));
    await idle();
  };
  const handlers = {
    async init() {
      epoch = closingRun ? 1 : 0; connected = closingRun; role = closingRun ? { 1: true } : {}; seq = 1; clock = 1; ds = new Set([1]);
      serverClock = 1; serverDs = new Set(closingRun ? [1] : []); sentSeq = closingRun ? 1 : 0; out = []; replies = []; pending = []; at = 0; ops = {};
      disk = { present: true, clock: 1, ds: new Set([1]) };
      closing = undefined; closeSent = false;
      if (closingRun) { startClosing(); await idle(); } else start();
    },
    ConnectWritable: () => connect(true), ConnectViewer: () => connect(false),
    Downgrade: () => { role[epoch] = false; },
    LocalMixed({ coalesce }) {
      seq = 2; clock = 2; ds.add(2); if (!coalesce) at += 1000;
      if (closing) {
        // A real edit of the real document: the closing wiring turns it into the actor's message.
        doc.transact(() => doc.getText('content').insert(0, 'typed'), 'typed');
        return idle();
      }
      return deliver({ type: 'local', vector: [{ client: 1, clock }], deletions: deletionsOf(ds), at });
    },
    SendUpdate() { out.push({ gen: epoch, kind: 'update', clock, ds: new Set(ds) }); sentSeq = seq; },
    SendProbe() { out.push({ gen: epoch, kind: 'probe' }); },
    ProcessUpdate() { const frame = out.shift(); if (role[frame.gen]) { serverClock = Math.max(serverClock, frame.clock); for (const n of frame.ds) serverDs.add(n); } },
    ProcessProbe() {
      const frame = out.shift();
      replies.push({ gen: frame.gen, kind: 'step2', clock: serverClock, ds: new Set(serverDs) });
      replies.push({ gen: frame.gen, kind: 'step1', clock: serverClock, ds: new Set(serverDs) });
    },
    Unsolicited() { replies.push({ gen: epoch, kind: 'step1', clock: serverClock, ds: new Set(serverDs) }); },
    ReceiveStep1() { pending.push(replies.shift()); },
    ReceiveStep2() { pending.push(replies.shift()); },
    DeliverStep1() { const reply = pending.shift(); return deliver({ type: 'frame-vector', generation: reply.gen, vector: [{ client: 1, clock: reply.clock }] }); },
    DeliverStep2() { const reply = pending.shift(); return deliver({ type: 'frame-deletions', generation: reply.gen, deletions: deletionsOf(reply.ds) }); },
    PeerFrames: () => deliver({ type: 'peer' }),
    Disconnect() { connected = false; },
    StatusCallback: () => deliver({ type: 'status', connected: false, generation: epoch, snapshot: snapshot() }),
    Settle: () => deliver({ type: 'settled' }),
    Abort: () => deliver({ type: 'abort' }),
    GiveUp: () => deliver({ type: 'give-up' }),
    Close() { const sent = deliver({ type: 'close' }); closeSent = true; return sent; },
    ClearDone: () => settle('clear', true, () => { disk = { present: false, clock: 0, ds: new Set() }; }),
    ClearFailure: () => settle('clear', false),
    WriteDone: () => settle('write', true, () => { disk = { present: true, clock: snap.clock, ds: snap.ds }; }),
    WriteFailure: () => settle('write', false),
    CleanDone: () => settle('clean', true),
    CleanFailure: () => settle('clean', false),
    // The process dies: a running storage effect does not finish, memory is lost, and the disk copy stays
    // (a deleted copy comes back empty when the next flush opens it).
    async Crash() {
      for (const [kind, op] of Object.entries(ops)) { delete ops[kind]; op.fail(new Error('process died')); }
      await actor.stop();
      closing = undefined; closeSent = false;
      if (!disk.present) disk = { present: true, clock: 0, ds: new Set() };
      connected = false; out = []; replies = []; pending = [];
      clock = disk.clock; ds = new Set(disk.ds); seq = clock; sentSeq = 0;
      start();
    },
    Idle() {},
    getState() {
      const state = actor.state();
      return {
        retained: state.copy === 'present', dirty: state.dirty, busy: state.busy, owed: state.owed,
        confirmed: state.ack.phase === 'confirmed', aConn: state.connected, aSettled: state.settled,
        aAborted: state.aborted, gaveUp: state.gaveUp, failed: state.failed, closed: overflowRun && state.closed,
        durClock: disk.present ? disk.clock : 0, durDs: disk.present ? [...disk.ds].sort().join() : '',
      };
    },
  };
  for (const [name, handler] of Object.entries({ ...handlers })) if (name !== 'getState') handlers['W' + name] = handler;
  handlers.initWitness = handlers.init;
  return handlers;
});

const witness = Boolean(process.env.FINCH_TRACE_TEST);
const result = await run({
  spec: resolve('quint/state-machines/EF01_instances.qnt'),
  main: witness ? ({ late: 'EF01_witness_late', clean: 'EF01_witness_clean', close: 'EF01_witness_close', overflow: 'EF01_witness_overflow' }[process.env.FINCH_TRACE_TEST] ?? 'EF01_witness') : (process.env.FINCH_MAIN ?? 'EF01_storage'),
  quintBin: resolve('quint/state-machines/node_modules/.bin/quint'), backend: 'typescript',
  nTraces: witness ? 1 : Number(process.env.FINCH_TRACES ?? 200), maxSteps: 40, seed: '20261109',
  init: witness ? 'initWitness' : undefined,
  step: witness ? 'stepWitness' : undefined,
  traceDir, driver,
  stateCheck: stateCheck(raw => {
    const s = Object.entries(raw).find(([key]) => key.endsWith('::s'))?.[1];
    if (!s) throw new Error('Quint trace lacks the EF01 state');
    const confirmed = s.inserts.every(n => n <= s.seenClock) && s.mine <= s.seenClock &&
      s.deletes.every(cp => [...cp.ds].every(n => s.seenDs.has(n)));
    return {
      retained: s.retained, dirty: s.dirty, busy: s.busy, owed: s.owed, confirmed, aConn: s.aConn, aSettled: s.aSettled,
      aAborted: s.aAborted, gaveUp: s.gaveUp, failed: s.failed, closed: overflowRun && s.aClosed,
      durClock: s.retained ? s.durClock : 0, durDs: s.retained ? [...s.durDs].sort().join() : '',
    };
  }, (spec, impl) => JSON.stringify(spec, number) === JSON.stringify(impl, number)),
});
console.log(JSON.stringify({ ...result, traceDir }));
