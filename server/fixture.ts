import * as binaryPages from './content/binaryPages.js';
/** Test construction only. Production never reads old ACL rows. */
import path from 'node:path';
import { ulid } from 'ulidx';
import type { SpaceRole, SpaceVisibility } from '../shared/contracts.js';
import * as users from './auth/store.js';
import * as storage from './storage.js';
import { query } from './db/pool.js';
import { actorFor } from './authorization/identity.js';
import * as S from './authorization/store.js';
import { admitIndexedTree, registerSpace } from './authorization/registration.js';
import { sweepIndex } from './testWait.js';

export * from './auth/store.js';

export * from './storage.js';

const bootstrap = { $: 'Person', id: 1 } as const;

async function sponsor(): Promise<string> {
  const id = await S.external('user', 1);
  await query(
    `INSERT INTO users(id,email,name,is_admin,is_system) VALUES ($1,'fixture-bootstrap@example.com','Fixture bootstrap',true,true) ON CONFLICT(id) DO NOTHING`,
    [id],
  );

  return id;
}

export async function createUser(input: users.CreateUserInput) {
  return S.transaction(async () => {
    const user = await users.createUser(input);
    const nat = await S.allocate('user', user.id);
    await S.apply({ $: 'SignIn' }, { $: 'FirstSignIn', user: nat, synced: false, invitation: { $: 'None' } });

    if (input.isAdmin) await S.apply(bootstrap, { $: 'AddAdmin', user: nat });

    return user;
  });
}

async function registerFixtureSpace(slug: string): Promise<void> {
  if (!(await S.node(slug))) {
    const info = await storage.getSpaceInfo(slug);

    if (!info) S.missing();
    await registerSpace(bootstrap, slug, info.name);
  }

  const fixtureUser = await sponsor();

  if ((await users.getMembershipRole(slug, fixtureUser)) !== 'admin') {
    await S.apply(bootstrap, { $: 'Grant', resource: await S.id('node', slug), grantee: { $: 'User', id: 1 }, role: 4 });
  }

  await admitIndexedTree(bootstrap, slug);
}

export async function createSpace(name: string, createdBy: string | null) {
  return S.transaction(async () => {
    const space = await storage.createSpace(name, createdBy ?? (await sponsor()));
    await registerFixtureSpace(space.slug);

    if (createdBy) await setMembership(space.slug, createdBy, 'admin');
    // Tests that need a populated space ask this helper for a space with a home page.
    await storage.createPage({ space: space.slug, parentPath: '', kind: 'doc', title: name, fileStem: 'index' });
    await registerFixtureSpace(space.slug);

    return (await storage.getSpaceInfo(space.slug))!;
  });
}

/** Admit synthetic indexed pages through the same commands as file fixtures. */
export async function admitIndexedPages(space: string): Promise<void> {
  await S.transaction(() => registerFixtureSpace(space));
}

/** A fixture create ends with the index converged: tests do not run the sweeper's timer (ADR 0025 R3). */
export async function createPage(...args: Parameters<typeof storage.createPage>) {
  const page = await S.transaction(async () => {
    const page = await storage.createPage(...args);
    await registerFixtureSpace(page.space);

    return page;
  });

  await sweepIndex();

  return page;
}

export async function uploadFilePage(...args: Parameters<typeof binaryPages.uploadFilePage>) {
  const page = await S.transaction(async () => {
    const page = await binaryPages.uploadFilePage(...args);
    await registerFixtureSpace(page.space);

    return page;
  });

  await sweepIndex();

  return page;
}

export async function setMembership(space: string, userId: string, role: SpaceRole) {
  return S.transaction(async () => {
    await registerFixtureSpace(space);
    await S.apply(bootstrap, {
      $: 'Grant',
      resource: await S.id('node', space),
      grantee: { $: 'User', id: await S.id('user', userId) },
      role: role === 'admin' ? 4 : role === 'editor' ? 3 : 1,
    });
  });
}

export async function removeMembership(space: string, userId: string) {
  return S.transaction(async () =>
    S.apply(bootstrap, { $: 'Revoke', resource: await S.id('node', space), grantee: { $: 'User', id: await S.id('user', userId) } }),
  );
}

export async function setSpaceVisibility(space: string, visibility: SpaceVisibility) {
  return S.transaction(async () => {
    await registerFixtureSpace(space);
    const resource = await S.id('node', space);
    await S.apply(bootstrap, { $: visibility === 'public' ? 'Publish' : 'Unpublish', resource });
    await S.apply(
      bootstrap,
      visibility === 'instance' ? { $: 'Grant', resource, grantee: { $: 'Group', id: 0 }, role: 1 } : { $: 'Revoke', resource, grantee: { $: 'Group', id: 0 } },
    );
  });
}

export async function updateUser(id: string, patch: users.UpdateUserInput) {
  return S.transaction(async () => {
    const user = await S.id('user', id);

    if (patch.disabled !== undefined) await S.apply(bootstrap, { $: patch.disabled ? 'DisableUser' : 'EnableUser', user });

    if (patch.isAdmin !== undefined) await S.apply(bootstrap, { $: patch.isAdmin ? 'AddAdmin' : 'RemoveAdmin', user });

    return users.updateUser(id, patch);
  });
}

export async function deletePage(id: string, deletedBy: string | null = null) {
  const resources = await import('./authorization/resources.js');
  const user = (await users.findUserById(deletedBy ?? (await sponsor())))!;

  return resources.remove(await actorFor(user), id, user);
}

export async function deleteSpace(id: string, deletedBy: string | null = null) {
  const resources = await import('./authorization/resources.js');
  const user = (await users.findUserById(deletedBy ?? (await sponsor())))!;

  return resources.remove(await actorFor(user), id, user);
}

export function fixtureActor() {
  return bootstrap;
}

export async function createFormFromTable(id: string) {
  const resources = await import('./authorization/resources.js');

  return resources.createFormFromTable(bootstrap, id);
}

export async function movePage(id: string, parentPath: string) {
  const resources = await import('./authorization/resources.js');
  const user = (await users.findUserById(await sponsor()))!;

  return resources.movePageToPath(bootstrap, id, parentPath, user);
}

export async function renameDocDirect(...args: Parameters<typeof storage.renameDocDirect>) {
  return S.transaction(async () => {
    const page = await storage.renameDocDirect(...args);
    await registerFixtureSpace(page.space);

    return page;
  });
}

export async function renamePageSlug(...args: Parameters<typeof storage.renamePageSlug>) {
  return S.transaction(async () => {
    const result = await storage.renamePageSlug(...args);
    const page = await storage.requireEntry(args[0]);
    await registerFixtureSpace(page.space);

    return result;
  });
}

export async function copyPage(...args: Parameters<typeof storage.copyPage>) {
  const resources = await import('./authorization/resources.js');

  return resources.createWrittenPage(bootstrap, args[1], args[2], () => storage.copyPage(...args));
}

export async function duplicatePage(...args: Parameters<typeof storage.duplicatePage>) {
  const resources = await import('./authorization/resources.js');
  const entry = await storage.requireEntry(args[0]);

  return resources.createWrittenPage(bootstrap, entry.space, storage.duplicateParentPath(entry), () => storage.duplicatePage(...args));
}

export * from './pageAccess.js';

/** Fixture restrictions and grants are accepted commands, never legacy rows. */
export async function setAccess(
  user: import('../shared/contracts.js').User,
  entry: storage.PageIndexEntry,
  visibility: 'space' | 'restricted',
  grants: Array<{ userId: string; role: 'viewer' | 'editor' }>,
) {
  await S.transaction(async () => {
    const actor = await actorFor(user),
      resource = await S.id('node', entry.id);

    await S.apply(actor, { $: visibility === 'restricted' ? 'Restrict' : 'Unrestrict', resource });
    const { snapshot } = await import('./authz/replay.js');

    for (const fact of snapshot((await S.current()).state)) {
      if (fact.relation.$ === 'GrantUser' && fact.object === resource)
        await S.apply(actor, { $: 'Revoke', resource, grantee: { $: 'User', id: fact.subject } });
    }

    for (const grant of grants)
      await S.apply(actor, { $: 'Grant', resource, grantee: { $: 'User', id: await S.id('user', grant.userId) }, role: grant.role === 'editor' ? 3 : 1 });
  });
}

export async function grantCreator(userId: string) {
  return S.transaction(async () => S.apply(bootstrap, { $: 'GrantCreator', grantee: { $: 'User', id: await S.id('user', userId) } }));
}
