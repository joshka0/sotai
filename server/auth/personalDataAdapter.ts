import type { DBAdapter, Where } from 'better-auth/adapters';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { activeTransactionClient, queryOne, withTransaction } from '../db/pool.js';
import { HttpError } from '../errors.js';
import { withPersonalDataWrite } from './personalData.js';
import { capturePinnedAdmission } from './emailProofs.js';
import { ENTRA_PROVIDER_ID } from './config.js';
import { currentSignupState } from './signupState.js';

const record = z.record(z.string(), z.unknown());

const ownedModels = new Set(['user', 'session', 'account', 'apikey', 'oauthClient', 'oauthAccessToken', 'oauthRefreshToken', 'oauthConsent', 'oauthClientResource', 'verification']);

export function personalDataAdapter(base: DBAdapter): DBAdapter {
  async function owners(model: string, data: Record<string, unknown>): Promise<string[]> {
    const field = model === 'user' ? 'id' : model === 'apikey' ? 'referenceId' : 'userId';

    if (typeof data[field] === 'string') return [data[field]];

    if (model === 'oauthClientResource' && typeof data.clientId === 'string') {
      const client = await base.findOne({ model: 'oauthClient', where: [{ field: 'clientId', value: data.clientId }] });

      return client ? owners('oauthClient', record.parse(client)) : [];
    }

    if (model === 'verification') {
      const value = typeof data.value === 'string' ? data.value : '';
      let userId = value;
      let email = typeof data.identifier === 'string' ? data.identifier : '';

      try {
        const decoded = record.safeParse(JSON.parse(value));

        if (decoded.success) {
          if (typeof decoded.data.userId === 'string') userId = decoded.data.userId;

          if (typeof decoded.data.email === 'string') email = decoded.data.email;
        }
      } catch { /* Password reset tokens hold a plain user id. */ }

      const user = await queryOne<{ id: string }>('SELECT id FROM users WHERE id::text=$1 OR lower(email)=lower($2)', [userId, email]);

      return user ? [user.id] : [];
    }

    return [];
  }

  async function lockOwners<A>(ids: string[], write: () => Promise<A>): Promise<A> {
    const ordered = [...new Set(ids)].sort();

    async function lock(index: number): Promise<A> {
      return index === ordered.length ? write() : withPersonalDataWrite(ordered[index], () => lock(index + 1));
    }

    try { return await lock(0); }
    catch (error) {
      // The code makes Better Auth's callback redirect to the sign-in screen with ?error=ACCOUNT_DISABLED, like the session hook does, instead of answering a bare 401.
      if (error instanceof HttpError && error.status === 401) throw new APIError('UNAUTHORIZED', { message: error.message, code: 'ACCOUNT_DISABLED' });
      throw error;
    }
  }

  async function existing<A>(model: string, where: Where[], update: Record<string, unknown>, empty: A, write: (where: Where[]) => Promise<A>): Promise<A> {
    if (!ownedModels.has(model)) return write(where);
    const rows = await base.findMany({ model, where });

    if (!rows.length) return empty;
    const parsed = rows.map(row => record.parse(row));
    const ids = parsed.map(row => z.string().parse(row.id));
    const userIds = (await Promise.all(parsed.map(row => owners(model, row)))).flat();
    userIds.push(...await owners(model, update));

    // Freeze the selected rows so a later match cannot escape its owner's lock.
    return lockOwners(userIds, () => write([...where, { field: 'id', operator: 'in', value: ids }]));
  }

  const fenced: DBAdapter = {
    ...base,
    async create<T extends Record<string, unknown>, R = T>(args: { model: string; data: Omit<T, 'id'>; select?: string[]; forceAllowId?: boolean }): Promise<R> {
      if (args.model === 'user' || !ownedModels.has(args.model)) return base.create<T, R>(args);

      return lockOwners(await owners(args.model, args.data), async () => {
        const result = await base.create<T, R>(args);
        const signup = currentSignupState();

        if (args.model === 'session' && signup && typeof args.data.userId === 'string') signup.signedInUser = args.data.userId;

        if (args.model === 'account' && signup && args.data.providerId === ENTRA_PROVIDER_ID && typeof args.data.userId === 'string') signup.linkedUser = args.data.userId;

        if (args.model === 'account' && args.data.providerId === 'credential' && typeof args.data.userId === 'string') {
          const row = await queryOne<{ id: string }>("SELECT id FROM accounts WHERE user_id=$1 AND provider_id='credential'", [args.data.userId]);

          if (row) await capturePinnedAdmission(row.id);
        }

        return result;
      });
    },
    async update<T>(args: Parameters<DBAdapter['update']>[0]): Promise<T | null> {
      return existing(args.model, args.where, args.update, null, where => base.update<T>({ ...args, where }));
    },
    async updateMany(args) {
      return existing(args.model, args.where, args.update, 0, where => base.updateMany({ ...args, where }));
    },
    async incrementOne<T>(args: Parameters<DBAdapter['incrementOne']>[0]): Promise<T | null> {
      return existing(args.model, args.where, args.set ?? {}, null, where => base.incrementOne<T>({ ...args, where }));
    },
    // Inside an open transaction the callback joins it (withTransaction does not nest).
    transaction: callback => activeTransactionClient() ? callback(fenced) : withTransaction(() => callback(fenced)),
  };

  return fenced;
}
