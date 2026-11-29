import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
/** Filter in SQL with the ids returned by the kernel, before ranking or counting. */
import type { User } from '../../shared/contracts.js';
import { check, lookup, readAnswer } from '../authz/kernel.js';
import { admin } from '../authz/subjects.js';
import type * as T from '../authz/types.js';
import { isAgentPath } from '../agentPath.js';
import { requestFor } from './identity.js';
import * as store from './store.js';

export type PageViewer =
  | { kind: 'user'; userId: string; isInstanceAdmin: boolean; principal?: Pick<User, 'id'>; grantedOnly?: boolean }
  | { kind: 'public'; space: string };

export interface VisiblePagesOptions {
  excludeTemplates?: boolean;
  action?: 'Read' | 'Edit';
}

export function userViewer(user: { id: string; isAdmin?: boolean }): Extract<PageViewer, { kind: 'user' }> {
  return { kind: 'user', userId: user.id, isInstanceAdmin: user.isAdmin === true, principal: user };
}

export function sqlParam(params: unknown[], value: unknown): string {
  params.push(value);

  return `$${params.length}`;
}

/**
 * The spaces whose `.agent/**` this request may read: those it administers (a Manage grant on the space), or all of
 * them for an instance administrator. Same rule as session.canAdministerSpace; an anonymous or token request has none.
 */
async function agentSpaces(state: T.State, req: T.Request, nodes: store.Node[]): Promise<string[]> {
  if (req.subject.$ !== 'User') return [];
  const slugs = nodes.filter((n) => n.type === 'space' && !n.deleted).map((n) => n.id);

  if (admin(snapshot(state), req.subject.id)) return slugs;
  const manage = await Promise.all(slugs.map(async (slug) => check(state, req, { $: 'Manage' }, await store.id('node', slug))));

  return slugs.filter((_, i) => manage[i]);
}

export async function visiblePagesSql(alias: string, viewer: PageViewer, params: unknown[], options: VisiblePagesOptions = {}): Promise<string> {
  if (viewer.kind === 'public') await store.refresh(); // an anonymous request skipped identity resolution's refresh (publicSites.isPublicPage)
  const { state, nodes } = await store.current();
  const req = await requestFor(viewer.kind === 'user' ? (viewer.principal ?? { id: viewer.userId }) : null);
  const result = lookup(state, req, { $: options.action ?? 'Read' }, { $: 'PageType' }, { $: 'None' });
  const facts = snapshot(state);

  const ids =
    result.$ === 'Results'
      ? await Promise.all(
          result.resources
            .filter(
              (n) =>
                (viewer.kind !== 'public' || !flag(facts, { $: 'Restricted' }, n)) &&
                (viewer.kind !== 'user' || !viewer.grantedOnly || readAnswer(state, req, n).$ === 'Found'),
            )
            .map((n) => store.external('node', n)),
        )
      : [];

  const conditions = [
    `${alias}.id = ANY(${sqlParam(params, ids)}::text[])`,
    `EXISTS (SELECT 1 FROM authorization_nodes admitted WHERE admitted.id=${alias}.id AND admitted.space=${alias}.space_slug AND admitted.path=${alias}.path AND NOT admitted.deleted)`,
  ];

  // `.agent/**` is for administrators of the space; the public conditions below exclude it for everyone else.
  conditions.push(
    `(NOT (${alias}.path = '.agent' OR substr(${alias}.path,1,7) = '.agent/') OR ${alias}.space_slug = ANY(${sqlParam(params, viewer.kind === 'user' ? await agentSpaces(state, req, nodes) : [])}::text[]))`,
  );

  if (viewer.kind === 'public')
    conditions.push(`${alias}.space_slug = ${sqlParam(params, viewer.space)}`, `NOT (${alias}.path = '.agent' OR substr(${alias}.path,1,7) = '.agent/')`);

  if (viewer.kind === 'public') conditions.push(`${alias}.kind <> 'artifact'`);

  if (viewer.kind === 'public' || options.excludeTemplates) conditions.push(`NOT (${alias}.path = '_templates' OR substr(${alias}.path,1,11) = '_templates/')`);

  return `(${conditions.join(' AND ')})`;
}

export async function readableFoldersFor(user: Pick<User, 'id'> | null, space: string, grantedOnly = false): Promise<Set<string>> {
  if (user === null) await store.refresh(); // an anonymous request skipped identity resolution's refresh (publicSites.isPublicPage)
  const { state, nodes } = await store.current();
  const req = await requestFor(user);
  const answer = lookup(state, req, { $: 'Read' }, { $: 'FolderType' }, { $: 'None' });

  if (answer.$ !== 'Results') return new Set();
  const agentOk = (await agentSpaces(state, req, nodes)).includes(space);
  const ids = await Promise.all(answer.resources.filter((n) => !grantedOnly || readAnswer(state, req, n).$ === 'Found').map((n) => store.external('node', n)));

  return new Set(
    ids.filter((id) =>
      nodes.some(
        (n) =>
          n.id === id &&
          !n.deleted &&
          n.space === space &&
          (agentOk || !isAgentPath(n.path)) &&
          (user !== null || !/^\.(?:agent)(?:\/|$)|^_templates(?:\/|$)/.test(n.path)),
      ),
    ),
  );
}
