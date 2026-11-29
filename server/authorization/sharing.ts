import type { User } from '../../shared/contracts.js';
import type { ShareNodeBody, ShareNodeResult } from '../../shared/sharing.js';
import type * as T from '../authz/types.js';
import * as K from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { admin } from '../authz/subjects.js';
import { request } from '../authz/authority.js';
import { isAgentPath } from '../agentPath.js';
import { assertNotDemoAccount } from '../demo.js';
import { queryOne } from '../db/pool.js';
import * as S from './store.js';
import { maySharePeople } from './sharingAuthority.pure.js';
import { emailResolvedUser } from '../auth/emailProofs.js';
import { shareNotice } from '../integrationHealth/checks.pure.js';
import { integrationHealth } from '../integrationHealth/store.js';

const ranks = ['none', 'viewer', 'commenter', 'editor', 'manager'];

export async function assertSharingNodeReachable(actor: T.Actor, node: S.Node | undefined): Promise<void> {
  if (!node?.space || !isAgentPath(node.path)) return;
  const { state } = await S.current();

  if (actor.$ !== 'Person' || !K.check(state, request(actor), { $: 'Manage' }, await S.id('node', node.space))) {
    // The existing store guard also accepts an instance administrator.
    const facts = snapshot(state);

    if (actor.$ !== 'Person' || !admin(facts, actor.id)) S.missing();
  }
}

export async function shareNode(user: User, actor: T.Actor, body: ShareNodeBody): Promise<ShareNodeResult> {
  return S.transaction(async () => {
    const { nodes, state } = await S.current();
    const target = body.node;
    const node = nodes.find(node => !node.deleted && ('id' in target ? node.id === target.id : node.space === target.space && node.path === target.path && node.type !== 'space'));

    if (!node) S.missing();

    if (node.type !== 'folder' && node.type !== 'page') S.invalid();
    const resource = await S.id('node', node.id);
    await assertSharingNodeReachable(actor, node);

    if (K.readAnswer(state, request(actor), resource).$ === 'NotFound') S.missing();

    if (!maySharePeople(state, actor, resource)) throw new S.AuthorizationError(403, 'forbidden');
    assertNotDemoAccount(user, 'Changing access');
    const results: ShareNodeResult['results'] = [];

    for (const person of body.people) {
      if (!maySharePeople((await S.current()).state, actor, resource)) {
        results.push({ person, status: 'error', error: 'forbidden' });
        continue;
      }

      const found = 'email' in person
        ? await emailResolvedUser(person.email)
        : await queryOne<{ id: string }>('SELECT id FROM users WHERE username=$1 AND NOT is_system', [person.username]);

      if (!found) {
        results.push({ person, status: 'error', error: 'no such user' });
        continue;
      }

      const grantee: T.Subject = { $: 'User', id: await S.id('user', found.id) };

      try {
        await S.apply(actor, body.role === 'none' ? { $: 'Revoke', resource, grantee } : { $: 'Grant', resource, grantee, role: ranks.indexOf(body.role) });
        results.push({ person, status: body.role === 'none' ? 'revoked' : 'granted' });
      } catch (error) {
        if (!(error instanceof S.AuthorizationError)) throw error;
        results.push({ person, status: 'error', error: error.reason === 'invalid' || error.reason === 'not_found' ? 'no such user' : 'forbidden' });
      }
    }

    // ADR 0042: only an instance admin learns that email resolution cannot work; others keep `no such user`.
    const unresolvedEmails = results.filter(r => 'email' in r.person && r.status === 'error' && r.error === 'no such user').length;
    const notice = shareNotice({ isAdmin: user.isAdmin, blocked: !integrationHealth().emailSharing, unresolvedEmails });

    return { nodeId: node.id, role: body.role, results, ...(notice ? { notice } : {}) };
  });
}
