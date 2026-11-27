import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';

export const COLLAB_CONTROL = 4;

export const COLLAB_READ_ONLY = 'READ_ONLY';

export type CollabControl =
  | { kind: 'checkpoint'; id: number }
  | { kind: 'accepted'; id: number; vector: Uint8Array }
  | { kind: 'refused'; id: number; reason: typeof COLLAB_READ_ONLY };

/** The decoder starts after the top-level type. Invalid frames have no authority. */
export function readCollabControl(decoder: decoding.Decoder): CollabControl | undefined {
  try {
    const op = decoding.readVarUint(decoder);
    const id = decoding.readVarUint(decoder);

    if (!Number.isSafeInteger(id) || id < 0) return;
    let frame: CollabControl;

    if (op === 0 && id > 0) frame = { kind: 'checkpoint', id };
    else if (op === 1 && id > 0) frame = { kind: 'accepted', id, vector: decoding.readVarUint8Array(decoder) };
    else if (op === 2 && decoding.readVarUint(decoder) === 0) frame = { kind: 'refused', id, reason: COLLAB_READ_ONLY };
    else return;

    return decoder.pos === decoder.arr.length ? frame : undefined;
  } catch { return; }
}

export function writeCollabControl(frame: CollabControl): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, COLLAB_CONTROL);
  encoding.writeVarUint(encoder, frame.kind === 'checkpoint' ? 0 : frame.kind === 'accepted' ? 1 : 2);
  encoding.writeVarUint(encoder, frame.id);

  if (frame.kind === 'accepted') encoding.writeVarUint8Array(encoder, frame.vector);

  if (frame.kind === 'refused') encoding.writeVarUint(encoder, 0);

  return encoding.toUint8Array(encoder);
}
