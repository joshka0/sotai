// Shared pieces of the client acknowledgement cases: a scripted server per case, the
// real web client against it, and small waiting helpers.
import { afterEach, test } from 'vitest';
import { setTimeout as delay } from 'node:timers/promises';
import * as Y from 'yjs';
import { Script, openClient, until, type Client, type Conn } from './scripted.ts';

export const item = (id: string, name: string, run: () => Promise<void>, timeout = 60_000) => test(`[${id}] ${name}`, run, timeout);

let scripts: Script[] = [];

let clients: Client[] = [];

/** Registers the per-case cleanup; every client gate file calls it once. */
export function setupClient() {
  afterEach(async () => {
    for (const c of clients.splice(0)) c.stop();

    for (const s of scripts.splice(0)) await s.stop();
  });
}

export async function fresh(setup: (s: Script) => void = () => undefined) {
  const s = await Script.start();
  scripts.push(s);
  setup(s);

  return s;
}

export async function open(script: Script, hooks?: Parameters<typeof openClient>[1]) {
  const c = await openClient(script, hooks);
  clients.push(c);

  return c;
}

export const viewerServer = (s: Script) => { s.writable = false; s.refuseDropped = true; s.autoAnswer = true; };

/** The id of the nth checkpoint request this connection received. */
export async function request(conn: Conn, n = 1): Promise<number> {
  await until(() => conn.requests.length >= n, 6_000,
    `no checkpoint request (frame type 4) reached the server; it saw ${conn.stepOneCount()} sync step 1 frames`);

  return conn.requests[n - 1];
}

/** Starts a confirmation wait; the answer is read later. */
export const ask = (c: Client, ms = 5_000) => c.ack.whenConfirmed(ms);

export async function settles<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  const lost = Symbol('pending');
  const v = await Promise.race([promise, delay(ms).then(() => lost)]);

  if (v === lost) throw new Error(`${label}: did not settle within ${ms} ms`);

  return v as T;
}

export const fullVector = (s: Script) => Y.encodeStateVector(s.doc);

export const garbage = (n: number) => Uint8Array.from({ length: n }, (_, i) => 0xf0 + (i % 8));

