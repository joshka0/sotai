import type * as T from '../authz/types.js';
import * as K from '../authz/kernel.js';
import * as S from './store.js';

/** Recheck at the authorization lock and record an admin-only content open. */
export async function recordContentRead(request: T.Request, resources: string[]): Promise<void> {
  const state = (await S.current()).state;
  const candidates: string[] = [];

  for (const resource of resources) {
    const nat = await S.id('node', resource);
    const answer = K.readAnswer(state, { ...request, now: Date.now() }, nat);

    if (answer.$ === 'NotFound') S.missing();

    if (request.subject.$ === 'User' && answer.$ === 'FoundByAdminRead') candidates.push(resource);
  }

  if (candidates.length === 0) return;
  await S.transaction(async () => {
    for (const resource of candidates) {
      const nat = await S.id('node', resource);
      const answer = K.readAnswer((await S.current()).state, { ...request, now: Date.now() }, nat);

      if (answer.$ === 'NotFound') S.missing();

      if (answer.$ !== 'FoundByAdminRead' || request.subject.$ !== 'User') continue;
      const node = await S.node(resource);
      const space = node?.type === 'space' ? node.id : node?.space;

      if (!space) throw new Error('resource has no space');
      const actor = await S.external('user', request.subject.id);
      await S.transactionClient()!.query("INSERT INTO audit_log(actor_id, action, target, meta) VALUES ($1, 'access.admin_read', $2, $3)", [actor, space, JSON.stringify({ resource })]);
    }
  });
}
