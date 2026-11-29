import { activeTransactionClient } from '../db/pool.js';
import { currentWriteCredential } from '../auth/writeCredential.js';
import { inRunWrites } from '../db/runWrites.js';

// N6/N10: the writer merges the committed snapshot with the live history,
// applies the patches and publishes only after COMMIT. A structural
// transaction needs that, and so does an assistant tool call, whose aborted
// edit must never reach the room (db/runWrites.ts).
export function shouldStageRoomWrite(): boolean {
  return !!activeTransactionClient() || inRunWrites() || !!currentWriteCredential()?.identity;
}
