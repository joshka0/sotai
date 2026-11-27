/**
 * SCIM user writes (INTENT rules 95 to 104). `POST /Users` joins on the Entra
 * object id (`externalId`). A new object id with the work email of a local
 * account converts that account (rule 96, 99, 100); otherwise it provisions a
 * new synced user (rule 95). The first Microsoft sign-in with that object id
 * then opens the same account (rule 98): Better Auth finds the Entra account
 * row written here.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import * as S from './store.js';
import { assertUserExists, bool, op, params, parse, ScimError, syncedUser } from './scimResources.js';
import { SyncConflict } from './syncCommon.js';
import { deleteUser, joinUser, setActive, updateProfile } from './syncUsers.js';

const email = z.object({ value: z.string().min(1), type: z.string().optional(), primary: z.boolean().optional() });

const createBody = z.object({
  externalId: z.string().min(1),
  active: bool.optional(),
  displayName: z.string().optional(),
  name: z.object({ formatted: z.string(), givenName: z.string(), familyName: z.string() }).partial().optional(),
  emails: z.array(email).optional(),
});

const patchBody = z.object({ Operations: z.array(z.object({ op, path: z.string().optional(), value: z.unknown().optional() })).min(1) });

/** Rule 99: only the work email identifies a person; `userName` (the UPN) never does. */
function workEmail(emails: z.infer<typeof email>[] | undefined): string {
  const work = emails?.find(e => e.type?.toLowerCase() === 'work')?.value.trim().toLowerCase();

  if (!work) throw new ScimError(400, 'invalidValue', 'A work email (emails[type eq "work"].value) is required.');

  return work;
}

function displayName(b: z.infer<typeof createBody>, fallback: string): string {
  const parts = [b.name?.givenName, b.name?.familyName].filter(Boolean).join(' ');

  return b.displayName?.trim() || b.name?.formatted?.trim() || parts || fallback;
}

/** The attributes Sotai keeps from a PATCH; Entra may send others, which Sotai does not store. */
interface Patch { active?: boolean; name?: string; email?: string }

function patchOf(operations: z.infer<typeof patchBody>['Operations']): Patch {
  const patch: Patch = {};

  const set = (path: string, value: unknown) => {
    const key = path.replace(/\s+/g, '').toLowerCase();

    if (key === 'active') patch.active = parse(bool, value);
    else if (key === 'displayname') patch.name = parse(z.string().min(1), value);
    else if (key === 'emails[typeeq"work"].value') patch.email = parse(z.string().min(1), value).trim().toLowerCase();
  };

  for (const o of operations) {
    if (o.op === 'remove') continue;

    if (o.path) set(o.path, o.value);
    else for (const [path, value] of Object.entries(parse(z.record(z.string(), z.unknown()), o.value))) set(path, value);
  }

  return patch;
}

/** The Sync module's conflicts are SCIM `uniqueness` errors (409) on this transport. */
async function asScim<A>(write: () => Promise<A>): Promise<A> {
  try { return await write(); } catch (error) {
    if (error instanceof SyncConflict) throw new ScimError(409, 'uniqueness', error.message);
    throw error;
  }
}

export function registerUserWrites(scim: FastifyInstance): void {
  scim.post('/scim/v2/Users', async (r, reply) => {
    const b = parse(createBody, r.body), address = workEmail(b.emails), active = b.active ?? true;
    const id = await asScim(() => joinUser({ oid: b.externalId, email: address, name: displayName(b, address), active }, 'scim'));
    reply.status(201);

    return syncedUser(id);
  });
  scim.patch('/scim/v2/Users/:id', async r => {
    const id = params(r).id, patch = patchOf(parse(patchBody, r.body).Operations);
    await assertUserExists(id);
    await asScim(() => S.transaction(async () => {
      if (patch.active !== undefined) await setActive(id, patch.active);
      await updateProfile(id, { name: patch.name, email: patch.email });
    }));

    return syncedUser(id);
  });
  scim.delete('/scim/v2/Users/:id', async (r, reply) => {
    await assertUserExists(params(r).id);
    await deleteUser(params(r).id, 'scim');

    return reply.code(204).send();
  });
}
