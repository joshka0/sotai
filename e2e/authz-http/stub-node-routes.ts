// Stub routes for space creators, agents, nodes, directories and logs
// (CONTRACT.md).

import { ACTION_NAMES, ACTIONS, KIND_NAMES, roleName, type Obj } from './model.ts';
import { HttpError, type Ctx } from './stub-state.ts';
import type { StubTarget } from './stub.ts';

export function nodeRoutes(stub: StubTarget) {
  const i = () => stub.i;
  const node = (ctx: Ctx) => i().node.kernel(ctx.params.id);

  // Space creators and agents.
  stub.on('PUT', '/api/space-creators/:type/:sid', (ctx) => stub.exec(ctx, { $: 'GrantCreator', grantee: stub.subject(ctx.params.type, ctx.params.sid) }));
  stub.on('DELETE', '/api/space-creators/:type/:sid', (ctx) => stub.exec(ctx, { $: 'RevokeCreator', grantee: stub.subject(ctx.params.type, ctx.params.sid) }));
  stub.on('POST', '/api/agents', (ctx) => stub.exec(ctx, { $: 'CreateAgent', maximum: stub.role(ctx.body?.maximum), scopes: stub.scopes(ctx.body?.scopes) }));
  stub.on('PATCH', '/api/agents/:id', (ctx) => stub.exec(ctx, { $: 'EditAgent', id: i().agent.kernel(ctx.params.id), maximum: stub.role(ctx.body?.maximum), scopes: stub.scopes(ctx.body?.scopes) }));
  stub.on('DELETE', '/api/agents/:id', (ctx) => stub.exec(ctx, { $: 'RevokeAgent', id: i().agent.kernel(ctx.params.id) }));
  stub.on('GET', '/api/agents/:id/audit', (ctx) => ({ status: 200, body: { entries: stub.wire(stub.kernel.call('agent_audit', [i().state!, stub.request(ctx), i().agent.kernel(ctx.params.id)])) } }));

  // The admin batch: a change with the role `none` is a revoke.
  stub.on('POST', '/api/admin/access/batch', (ctx) => {
    const changes = (ctx.body?.changes as Array<{ space: string; subject: { type: string; id: string }; role: string }>).map((c): Obj => {
      const space = i().node.kernel(c.space);
      const grantee = stub.subject(c.subject.type, c.subject.id);

      return c.role === 'none' ? { $: 'SpaceRevoke', space, grantee } : { $: 'SpaceGrant', space, grantee, role: stub.role(c.role) };
    });

    return stub.batch(ctx, changes);
  });

  // Nodes.
  stub.on('POST', '/api/spaces', (ctx) => {
    const created = stub.exec(ctx, { $: 'CreateSpace' });
    stub.addHome(i().node.kernel(String((created.body as { id: string }).id)));

    return created;
  });
  // The home page of a space, by path, for a caller who may read it.
  stub.on('GET', '/api/resolve', (ctx) => {
    const home = i().homes.get(i().node.kernel(ctx.query.get('space') ?? ''));
    const req = stub.request(ctx);

    if (home === undefined || ctx.query.get('path') !== 'index.md' || (stub.kernel.call('read_answer', [i().state!, req, home]) as Obj).$ === 'NotFound') throw new HttpError(404, 'not_found');

    return { status: 200, body: { id: i().node.server(home), path: 'index.md' } };
  });
  stub.on('POST', '/api/folders', (ctx) => stub.exec(ctx, { $: 'CreateFolder', parent: i().node.kernel(String(ctx.body?.parent)) }));
  stub.on('POST', '/api/pages', (ctx) => {
    if (ctx.body && 'id' in ctx.body) throw new HttpError(400, 'invalid');
    const actor = stub.actor(ctx.who);
    const key = typeof ctx.body?.retryKey === 'string' ? `${actor.$}:${actor.id}:${ctx.body.retryKey}` : undefined;

    if (key !== undefined && i().retry.has(key)) return { status: 200, body: { id: i().retry.get(key) } };
    const r = stub.exec(ctx, { $: 'CreatePage', parent: i().node.kernel(String(ctx.body?.parent)) });

    if (key !== undefined) i().retry.set(key, (r.body as { id: string }).id);

    return r;
  });
  stub.on('GET', '/api/nodes', (ctx) => {
    const type = ctx.query.get('type') ?? '';
    const kind = { instance: 'InstanceType', space: 'SpaceType', folder: 'FolderType', page: 'PageType' }[type];
    const action = Object.entries(ACTION_NAMES).find(([, v]) => v === (ctx.query.get('can') ?? 'read'))?.[0];

    if (!kind || !action) throw new HttpError(400, 'invalid');
    const within = ctx.query.get('within');
    const req = stub.request(ctx);

    if (stub.mode === 'permit-all') {
      const facts = stub.facts();
      const ids = [0, ...facts.objects('Space'), ...facts.objects('Folder'), ...facts.objects('Page')].filter((n) => KIND_NAMES[facts.kind(n)] === type);

      return { status: 200, body: { ids: ids.map((n) => i().node.server(n)) } };
    }

    const answer = stub.kernel.call('lookup', [i().state!, req, { $: action }, { $: kind }, within === null ? { $: 'None' } : { $: 'Some', value: i().node.kernel(within) }]) as Obj;

    if (answer.$ === 'LookupNotFound') throw new HttpError(404, 'not_found');

    return { status: 200, body: { ids: (answer.resources as number[]).map((n) => i().node.server(n)) } };
  });
  stub.on('GET', '/api/nodes/:id', (ctx) => {
    const r = node(ctx);
    const req = stub.request(ctx);
    const type = KIND_NAMES[stub.facts().kind(r)] || 'page';

    if (stub.mode === 'permit-all') return { status: 200, body: { id: ctx.params.id, type, role: 'manager', can: Object.fromEntries(Object.values(ACTION_NAMES).map((a) => [a, true])) } };

    if ((stub.kernel.call('read_answer', [i().state!, req, r]) as Obj).$ === 'NotFound') throw new HttpError(404, 'not_found');
    const can = Object.fromEntries(ACTIONS.map((a) => [ACTION_NAMES[a], stub.kernel.call('check', [i().state!, req, { $: a }, r]) === true]));

    return { status: 200, body: { id: ctx.params.id, type, role: roleName(stub.kernel.call('recheck', [i().state!, req, r]) as number), can } };
  });
  stub.on('PUT', '/api/nodes/:id/grants/:type/:sid', (ctx) => stub.exec(ctx, { $: 'Grant', resource: node(ctx), grantee: stub.subject(ctx.params.type, ctx.params.sid), role: stub.role(ctx.body?.role) }));
  stub.on('DELETE', '/api/nodes/:id/grants/:type/:sid', (ctx) => stub.exec(ctx, { $: 'Revoke', resource: node(ctx), grantee: stub.subject(ctx.params.type, ctx.params.sid) }));
  stub.on('GET', '/api/nodes/:id/grants', (ctx) => {
    if (stub.mode === 'permit-all') {
      stub.request(ctx);
      const grants = stub.facts().list.filter((f) => f.object === node(ctx) && ['GrantUser', 'GrantGroup', 'GrantAgent'].includes((f.relation as Obj).$));

      return { status: 200, body: { grants: stub.wire(grants) } };
    }

    const answer = stub.kernel.call('list_grants', [i().state!, stub.request(ctx), node(ctx)]) as Obj;

    if (answer.$ === 'GrantsNotFound') throw new HttpError(404, 'not_found');

    return { status: 200, body: { grants: stub.wire(answer.grants) } };
  });
  // The answer shape of CONTRACT.md: the kernel's entries in kernel order, each with the `time` of the event that
  // wrote it, and the people they name. The times come from the event prefix of the kernel state.
  stub.on('GET', '/api/nodes/:id/audit', (ctx) => {
    const state = i().state!;
    let entries = stub.kernel.call('audit', [state, stub.request(ctx), node(ctx)]) as Obj[];
    const times = entries.length ? stub.auditTimes(state, node(ctx)) : [];

    if (stub.mode === 'audit-person-duplicate') {
      // The fault: each Person entry of a change on a folder or page appears twice.
      const xs = stub.kernel.call('kernel/replay:snapshot', [state]);
      const content = (e: Obj) => (e.actor as Obj)?.$ === 'Person' && ['Grant', 'Revoke', 'Restrict', 'Unrestrict'].includes((e.command as Obj)?.$ as string) && (stub.kernel.call('kernel/tree:node_kind', [xs, (e.command as Obj).resource]) as number) >= 3;
      const twice = entries.flatMap((e, k) => (content(e) ? [[e, times[k]], [e, times[k]]] : [[e, times[k]]]) as Array<[Obj, string]>);
      entries = twice.map(([e]) => e);
      times.splice(0, times.length, ...twice.map(([, t]) => t));
    }

    const wired = stub.wire(entries) as Obj[];

    return { status: 200, body: { entries: wired.map((e, k) => ({ ...e, time: times[k] })), people: [] } };
  });
  stub.on('PUT', '/api/nodes/:id/restriction', (ctx) => stub.exec(ctx, { $: 'Restrict', resource: node(ctx) }));
  stub.on('DELETE', '/api/nodes/:id/restriction', (ctx) => stub.exec(ctx, { $: 'Unrestrict', resource: node(ctx) }));
  stub.on('PUT', '/api/nodes/:id/publication', (ctx) => stub.exec(ctx, { $: 'Publish', resource: node(ctx) }));
  stub.on('DELETE', '/api/nodes/:id/publication', (ctx) => stub.exec(ctx, { $: 'Unpublish', resource: node(ctx) }));
  stub.on('POST', '/api/nodes/:id/share-links', (ctx) => {
    const at = ctx.body?.expiresAt;
    const expiry: Obj = at === undefined ? { $: 'None' } : { $: 'Some', value: Date.parse(String(at)) };

    if (expiry.$ === 'Some' && !Number.isSafeInteger(expiry.value as number)) throw new HttpError(400, 'invalid');

    return stub.exec(ctx, { $: 'CreateLink', resource: node(ctx), expiry });
  });
  stub.on('DELETE', '/api/share-links/:id', (ctx) => stub.exec(ctx, { $: 'RevokeLink', id: i().link.kernel(ctx.params.id) }));
  stub.on('DELETE', '/api/nodes/:id', (ctx) => stub.exec(ctx, { $: 'DeleteResource', id: node(ctx) }));
  stub.on('POST', '/api/nodes/:id/move', (ctx) => stub.exec(ctx, { $: 'MoveResource', id: node(ctx), destination: i().node.kernel(String(ctx.body?.destination)) }));

  // Directories and logs.
  stub.on('GET', '/api/space-directory', (ctx) => ({ status: 200, body: { spaces: stub.wire(stub.kernel.call('space_directory', [i().state!, stub.request(ctx)])) } }));
  stub.on('GET', '/api/admin-membership-log', (ctx) => ({ status: 200, body: { entries: stub.wire(stub.kernel.call('admin_membership_audit', [i().state!, stub.request(ctx)])) } }));
}
