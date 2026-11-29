/**
 * SCIM group writes, in the forms the Entra provisioning service sends: a
 * member is a bare `{value}` (a user's SCIM id, or a synced group's key), and
 * a removal may name its member in the path (`members[value eq "<id>"]`).
 * The kernel decides every refusal (an unknown group or member is Invalid),
 * with the status codes of e2e/authz-http/CONTRACT.md.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type * as T from '../authz/types.js';
import * as S from './store.js';
import { assertGroupExists, op, params, parse, ScimError, syncedGroup } from './scimResources.js';
import { addMember, createGroup, deleteGroup, removeMember, renameGroup, setMembers } from './syncGroups.js';

const memberList = z.array(z.object({ value: z.string().min(1) }));

const createBody = z.object({ externalId: z.string().min(1), displayName: z.string().min(1), members: memberList.optional() });

const putBody = z.object({ displayName: z.string().min(1).optional(), members: memberList.default([]) });

const patchBody = z.object({ Operations: z.array(z.object({ op, path: z.string().optional(), value: z.unknown().optional() })).min(1) });

async function member(value: string): Promise<T.Subject> {
  const group = await S.id('group', value);

  return group !== S.UNKNOWN ? { $: 'Group', id: group } : { $: 'User', id: await S.id('user', value) };
}

const members = (value: unknown) => Promise.all(parse(memberList, value).map((m) => member(m.value)));

const MEMBER_PATH = /^members\[value eq "((?:[^"\\]|\\.)*)"\]$/i;

async function applyOperation(key: string, group: number, o: z.infer<typeof patchBody>['Operations'][number]): Promise<void> {
  const path = o.path?.trim();

  if (path === undefined) {
    // A pathless replace carries attributes as an object: {"displayName": "..."}.
    const attributes = parse(z.object({ displayName: z.string().min(1).optional(), externalId: z.string().optional() }), o.value);

    if (attributes.externalId !== undefined && attributes.externalId !== key) throw new ScimError(400, 'mutability', 'externalId cannot change.');

    if (attributes.displayName !== undefined) await renameGroup(key, group, attributes.displayName);

    return;
  }

  const target = MEMBER_PATH.exec(path);

  if (target && o.op === 'remove') {
    await removeMember(group, await member(target[1].replace(/\\(.)/g, '$1')));

    return;
  }

  switch (path.toLowerCase()) {
    case 'displayname':
      if (o.op === 'remove') throw new ScimError(400, 'mutability', 'displayName cannot be removed.');

      return renameGroup(key, group, parse(z.string().min(1), o.value));
    case 'externalid':
      if (parse(z.string(), o.value) !== key) throw new ScimError(400, 'mutability', 'externalId cannot change.');

      return;
    case 'members': {
      if (o.op === 'replace') {
        await setMembers(group, await members(o.value ?? []));

        return;
      }

      if (o.op === 'remove' && o.value === undefined) {
        await setMembers(group, []);

        return;
      }

      for (const m of await members(o.value)) await (o.op === 'add' ? addMember : removeMember)(group, m);

      return;
    }

    default:
      throw new ScimError(400, 'invalidPath', `Path "${path}" is not supported.`);
  }
}

export function registerGroupWrites(scim: FastifyInstance): void {
  const group = async (r: FastifyRequest) => {
    await assertGroupExists(params(r).key);

    return S.id('group', params(r).key);
  };

  scim.post('/scim/v2/Groups', async (r, reply) => {
    const b = parse(createBody, r.body);
    await S.transaction(async () => {
      const nat = await createGroup(b.externalId, b.displayName);

      if (b.members?.length) await setMembers(nat, await members(b.members));
    });
    reply.status(201);

    return syncedGroup(b.externalId);
  });
  scim.put('/scim/v2/Groups/:key', async (r) => {
    const b = parse(putBody, r.body),
      key = params(r).key;

    await S.transaction(async () => {
      const g = await group(r);

      if (b.displayName !== undefined) await renameGroup(key, g, b.displayName);
      await setMembers(g, await members(b.members));
    });

    return syncedGroup(key);
  });
  scim.patch('/scim/v2/Groups/:key', async (r, reply) => {
    const b = parse(patchBody, r.body),
      key = params(r).key;

    await S.transaction(async () => {
      const g = await group(r);

      for (const o of b.Operations) await applyOperation(key, g, o);
    });

    return reply.code(204).send();
  });
  scim.delete('/scim/v2/Groups/:key', async (r, reply) => {
    await S.transaction(async () => {
      await deleteGroup(await group(r));
    });

    return reply.code(204).send();
  });
}
