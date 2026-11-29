import * as decoding from 'lib0/decoding';

export const MESSAGE_SYNC = 0;

export const MESSAGE_AWARENESS = 1;

export const SYNC_STEP_1 = 0;

export function isReadOnlySafeFrame(raw: ArrayBuffer | Uint8Array): boolean {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const decoder = decoding.createDecoder(bytes);
    const topType = decoding.readVarUint(decoder);

    if (topType === MESSAGE_AWARENESS) return true;

    if (topType === MESSAGE_SYNC) return decoding.readVarUint(decoder) === SYNC_STEP_1;

    return false; // unknown top-level type: fail closed
  } catch {
    return false; // malformed frame: fail closed
  }
}

/** True when the frame is a sync step 1 — a peer announcing its state vector. */
export function isSyncStep1Frame(raw: ArrayBuffer | Uint8Array): boolean {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const decoder = decoding.createDecoder(bytes);

    if (decoding.readVarUint(decoder) !== MESSAGE_SYNC) return false;

    return decoding.readVarUint(decoder) === SYNC_STEP_1;
  } catch {
    return false;
  }
}

/** Top-level y-protocol message type of a frame, or -1 for a malformed one. */
export function frameTopType(raw: ArrayBuffer | Uint8Array): number {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);

    return decoding.readVarUint(decoding.createDecoder(bytes));
  } catch {
    return -1;
  }
}

