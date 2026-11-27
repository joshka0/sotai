// Stub routes for identity, users, the SCIM sync and groups (CONTRACT.md).

import * as auth from '../auth/client.ts';
import type { Obj } from './model.ts';
import { HttpError, type Ctx, type Handler } from './stub-state.ts';
import type { StubTarget } from './stub.ts';

export function identityRoutes(stub: StubTarget) {
  const i = () => stub.i;
  const group = (ctx: Ctx) => i().group.kernel(ctx.params.key);

  stub.on('GET', '/api/health', () => ({ status: 200, body: { ok: true } }));

  // Identity: the subset of the sign-in API that the gate uses.
  stub.on('POST', '/api/auth/sign-up/email', (ctx) => {
    if (ctx.body?.email !== auth.bootstrapEmail || i().state !== undefined) return { status: 403, body: { error: 'sign-up needs an invitation' } };
    i().state = { $: 'Genesis', admin: 1, directory: [], seed: [] };
    i().users.set(1, { email: auth.bootstrapEmail, password: ctx.body.password, synced: false });

    return { status: 200, body: { user: { id: i().user.server(1) } }, cookie: stub.session(1) };
  });
  stub.on('POST', '/api/auth/sign-in/email', (ctx) => {
    const n = i().byEmail(ctx.body?.email);

    if (n === undefined || i().users.get(n)!.password !== ctx.body?.password || !stub.facts().active(n)) return { status: 401, body: { error: 'invalid credentials' } };

    return { status: 200, body: { user: { id: i().user.server(n) } }, cookie: stub.session(n) };
  });
  stub.on('GET', '/api/auth/get-session', (ctx) => {
    const n = ctx.cookie === undefined ? undefined : i().sessions.get(ctx.cookie);

    return n === undefined ? { status: 200, body: null } : { status: 200, body: { user: { id: i().user.server(n), email: i().users.get(n)!.email } } };
  });
  stub.on('POST', '/stub/sso', (ctx) => {
    const email = String(ctx.body?.email);
    const existing = i().byOid(ctx.body?.oid) ?? i().byEmail(email);

    if (existing !== undefined) {
      const ok = i().users.get(existing)!.synced && stub.facts().active(existing);

      return ok ? { status: 201, body: {}, cookie: stub.session(existing) } : { status: 401, body: { error: 'refused' } };
    }

    const n = i().newUser(email, '', true);

    try {
      stub.run({ $: 'SignIn' }, { $: 'FirstSignIn', user: n, synced: true, invitation: { $: 'None' } });
    } catch {
      i().users.delete(n);

      return { status: 401, body: { error: 'refused' } };
    }

    return { status: 201, body: {}, cookie: stub.session(n) };
  });
  stub.on('POST', '/api/invites', (ctx) => {
    const actor = stub.actor(ctx.who);

    if (actor.$ !== 'Person' || (stub.mode === 'reference' && !stub.facts().admin(actor.id as number))) throw new HttpError(403, 'forbidden');

    if (i().byEmail(ctx.body?.email) !== undefined) return { status: 409, body: { error: 'a user with this email already exists' } };
    const grants = (ctx.body?.grants ?? []).map((g: any) => ({ $: 'InvitationGrant', resource: i().node.kernel(String(g.node)), role: stub.role(g.role) }));
    const token = i().secret('inv_');
    i().invites.set(token, { email: ctx.body.email, inviter: actor.id as number, grants, used: false });

    return { status: 201, body: { id: token, url: `/invite/${token}` } };
  });
  stub.on('POST', '/api/invite/:token/accept', (ctx) => {
    const invite = i().invites.get(ctx.params.token);

    if (!invite || invite.used || invite.email !== ctx.body?.email) return { status: 410, body: { error: 'invite is not valid' } };
    const n = i().newUser(invite.email, ctx.body.password, false);

    try {
      stub.run({ $: 'SignIn' }, { $: 'FirstSignIn', user: n, synced: false, invitation: { $: 'Some', value: { $: 'Invitation', inviter: invite.inviter, grants: invite.grants } } });
    } catch (e) {
      i().users.delete(n);
      throw e;
    }

    invite.used = true;

    return { status: 201, body: {}, cookie: stub.session(n) };
  });

  // Users.
  stub.on('PATCH', '/api/users/:id', (ctx) => {
    const user = i().user.kernel(ctx.params.id);

    if (typeof ctx.body?.disabled === 'boolean') return stub.exec(ctx, { $: ctx.body.disabled ? 'DisableUser' : 'EnableUser', user });

    if (typeof ctx.body?.isAdmin === 'boolean') return stub.exec(ctx, { $: ctx.body.isAdmin ? 'AddAdmin' : 'RemoveAdmin', user });
    throw new HttpError(400, 'invalid');
  });
  stub.on('DELETE', '/api/users/:id', (ctx) => stub.exec(ctx, { $: 'DeleteUser', user: i().user.kernel(ctx.params.id) }));

  // SCIM (the Entra sync).
  const scim = (h: Handler): Handler => (ctx) => {
    if (ctx.who.kind !== 'sync') throw new HttpError(401, 'unauthenticated');

    return h(ctx);
  };

  // On SCIM routes an unknown or removed user or group answers 404 with a SCIM
  // error body and no kernel reason (CONTRACT.md, decision 16).
  const notFound = { status: 404, body: { schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'], status: '404', detail: 'resource not found' } };
  const existingGroup = (h: Handler): Handler => (ctx) => (stub.facts().scimTargetMissing({ $: 'DeleteGroup', group: group(ctx) }) ? notFound : h(ctx));
  const existingUser = (h: Handler): Handler => (ctx) => (stub.facts().scimTargetMissing({ $: 'DeleteUser', user: i().user.kernel(ctx.params.id) }) ? notFound : h(ctx));
  const member = (m: any): Obj => stub.subject(String(m?.type).toLowerCase(), String(m?.value));
  stub.on('POST', '/scim/v2/Groups', scim((ctx) => {
    const key = String(ctx.body?.externalId);
    const r = stub.exec(ctx, { $: 'CreateGroup', id: i().group.kernel(key), synced: true });

    return { status: 201, body: { ...(r.body as object), id: key } };
  }));
  stub.on('PATCH', '/scim/v2/Groups/:key', scim(existingGroup((ctx) => {
    let last = { status: 200 } as { status: number; body?: unknown };

    for (const op of ctx.body?.Operations ?? []) {
      if (op.op === 'replace' && op.path === 'displayName') last = stub.exec(ctx, { $: 'RenameGroup', group: group(ctx), name: String(op.value) });
      else if (op.path === 'members' && (op.op === 'add' || op.op === 'remove')) {
        for (const m of op.value ?? []) last = stub.exec(ctx, { $: op.op === 'add' ? 'AddMember' : 'RemoveMember', group: group(ctx), member: member(m) });
      } else throw new HttpError(400, 'invalid');
    }

    return last;
  })));
  stub.on('PUT', '/scim/v2/Groups/:key', scim(existingGroup((ctx) => stub.exec(ctx, { $: 'SetMembers', group: group(ctx), members: (ctx.body?.members ?? []).map(member) }))));
  stub.on('DELETE', '/scim/v2/Groups/:key', scim(existingGroup((ctx) => stub.exec(ctx, { $: 'DeleteGroup', group: group(ctx) }))));
  // Entra sends one request for a new user and for a conversion. The work
  // email decides: no account provisions, a local account converts (rule 99),
  // and a synced account is a uniqueness conflict of the SCIM layer.
  stub.on('POST', '/scim/v2/Users', scim((ctx) => {
    const email = String(ctx.body?.emails?.find((e: any) => e?.type === 'work')?.value);
    const existing = i().byEmail(email);

    if (existing === undefined) {
      const n = i().newUser(email, '', true);
      i().users.get(n)!.oid = ctx.body?.externalId;

      try {
        stub.run({ $: 'Sync' }, { $: 'ProvisionUser', user: n, active: ctx.body?.active !== false });
      } catch (e) {
        i().users.delete(n);
        throw e;
      }

      return { status: 201, body: { id: i().user.server(n) } };
    }

    const account = i().users.get(existing)!;

    if (account.synced) return { status: 409, body: { schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'], status: '409', scimType: 'uniqueness' } };
    stub.run({ $: 'Sync' }, { $: 'ConvertUser', user: existing });
    account.synced = true;
    account.oid = ctx.body?.externalId;

    for (const [token, user] of i().sessions) if (user === existing) i().sessions.delete(token);

    return { status: 201, body: { id: i().user.server(existing) } };
  }));
  stub.on('PATCH', '/scim/v2/Users/:id', scim(existingUser((ctx) => {
    const op = (ctx.body?.Operations ?? [])[0];

    if (op?.path !== 'active' || typeof op.value !== 'boolean') throw new HttpError(400, 'invalid');

    return stub.exec(ctx, { $: op.value ? 'EnableUser' : 'DisableUser', user: i().user.kernel(ctx.params.id) });
  })));
  stub.on('DELETE', '/scim/v2/Users/:id', scim(existingUser((ctx) => stub.exec(ctx, { $: 'DeleteUser', user: i().user.kernel(ctx.params.id) }))));

  // Groups.
  stub.on('POST', '/api/groups', (ctx) => {
    const key = String(ctx.body?.key);
    const r = stub.exec(ctx, { $: 'CreateGroup', id: i().group.kernel(key), synced: false });

    return { status: 201, body: { ...(r.body as object), key } };
  });
  stub.on('PATCH', '/api/groups/:key', (ctx) => stub.exec(ctx, { $: 'RenameGroup', group: group(ctx), name: String(ctx.body?.name) }));
  stub.on('DELETE', '/api/groups/:key', (ctx) => stub.exec(ctx, { $: 'DeleteGroup', group: group(ctx) }));
  stub.on('PUT', '/api/groups/:key/members', (ctx) => stub.exec(ctx, { $: 'SetMembers', group: group(ctx), members: (ctx.body?.members ?? []).map((m: any) => stub.subject(m.type, m.id)) }));
  stub.on('PUT', '/api/groups/:key/members/:type/:sid', (ctx) => stub.exec(ctx, { $: 'AddMember', group: group(ctx), member: stub.subject(ctx.params.type, ctx.params.sid) }));
  stub.on('DELETE', '/api/groups/:key/members/:type/:sid', (ctx) => stub.exec(ctx, { $: 'RemoveMember', group: group(ctx), member: stub.subject(ctx.params.type, ctx.params.sid) }));
  stub.on('PUT', '/api/groups/:key/managers/:uid', (ctx) => stub.exec(ctx, { $: 'AppointManager', group: group(ctx), user: i().user.kernel(ctx.params.uid) }));
  stub.on('DELETE', '/api/groups/:key/managers/:uid', (ctx) => stub.exec(ctx, { $: 'RemoveManager', group: group(ctx), user: i().user.kernel(ctx.params.uid) }));

  const signedIn = (ctx: Ctx): number => {
    if (ctx.who.kind !== 'user' || !stub.facts().active(ctx.who.nat)) throw new HttpError(401, 'unauthenticated');

    return ctx.who.nat;
  };

  stub.on('GET', '/api/groups/:key', (ctx) => {
    const answer = stub.kernel.call('group_info', [i().state!, signedIn(ctx), group(ctx)]) as Obj;

    if (answer.$ === 'GroupNotFound') throw new HttpError(404, 'not_found');

    return { status: 200, body: { members: stub.wire(answer.members), synced: answer.synced } };
  });
  stub.on('GET', '/api/me/groups', (ctx) => {
    const names = stub.kernel.call('group_names', [i().state!, signedIn(ctx)]) as number[];

    return { status: 200, body: { groups: names.map((g) => i().group.server(g)) } };
  });

}
