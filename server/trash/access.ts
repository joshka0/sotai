/** Historical readers control trash metadata, separately from restored policy. */
import type { User } from '../../shared/contracts.js';
import type { TrashRow } from './service.js';

export async function canReadTrashedTarget(actor: User, row: TrashRow): Promise<boolean> {
  return !actor.disabled && (row.payload?.readers ?? []).includes(actor.id);
}
