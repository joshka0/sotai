// Shared pieces of the server cases (ADR 0034 wire contract).
import * as Y from 'yjs';
import { Wire, OP_REFUSED, READ_ONLY } from './wire.ts';

export const REFUSED_FRAME = '4,2,0,0';

export const vectorOf = (bytes: Uint8Array) => Y.decodeStateVector(bytes);

export const sameVector = (a: Map<number, number>, b: Map<number, number>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

/** Sends one mutating frame from a read-only client and returns after the refusal for it arrives. */
export async function refusedMutation(wire: Wire, frame: (doc: Y.Doc) => Uint8Array, markerText: string, label: string) {
  const from = wire.frames.length;
  wire.edit(t => t.insert(t.length, `\n\n${markerText}\n`));
  wire.send(frame(wire.doc));
  await wire.waitControl(p => p.op === OP_REFUSED && p.id === 0 && p.reason === READ_ONLY, from, 5_000, `${label}: no [4,2,0,0] after the dropped frame`);
}
