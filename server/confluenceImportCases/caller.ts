import type { User } from '../../shared/contracts.js';
import type { ImportCaller } from '../markdownImport/commit.js';

/** The caller of a job that a test starts without a request: a session of `user` that stays valid. */
export function sessionCaller(user: User): ImportCaller {
  const credentialId = `test-session-${user.id}`;

  return { userId: user.id, kind: 'session', credentialId, reauthenticate: async () => ({ user, kind: 'session', credentialId }) };
}
