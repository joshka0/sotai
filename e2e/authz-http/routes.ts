// The HTTP request for each kernel command (CONTRACT.md, "Commands").

import type { Value } from '../authz/encoding.ts';
import { emailOf, enc, objectId, ulidLike, type Request } from './answers.ts';
import { NotExpressible } from './expressible.ts';
import { roleName, type Obj } from './model.ts';
import type { World } from './world.ts';

export function subjectPath(world: World, s: Obj): string {
  switch (s.$) {
    case 'User': return `user/${enc(world.ids.user(s.id as number))}`;
    case 'Group': return `group/${enc(world.ids.group(s.id as number))}`;
    case 'Agent': return `agent/${enc(world.ids.agent(s.id as number))}`;
    default: return 'anonymous/-';
  }
}

export function subjectBody(world: World, s: Obj) {
  const [type, id] = subjectPath(world, s).split('/');

  return { type, id: decodeURIComponent(id) };
}

function scimMember(world: World, s: Obj) {
  const { type, id } = subjectBody(world, s);

  return { value: id, type: type[0].toUpperCase() + type.slice(1) };
}

// The Entra user payload of a provisioning or conversion request. Every call
// has a fresh object id and a user name that is not an email of any account,
// so only the work email can match (rule 99).
function scimUser(world: World, workEmail: string, active: boolean) {
  const n = ++world.counter;

  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
    externalId: objectId(n),
    userName: `entra.${n}@corp.example.net`,
    active,
    emails: [{ type: 'work', value: workEmail, primary: true }],
    displayName: `Entra User ${n}`,
  };
}

// The HTTP request for a kernel command (CONTRACT.md, "Commands").
export function route(world: World, actor: Obj, cmd: Obj): Omit<Request, 'auth' | 'credential'> {
  const node = (n: Value) => enc(world.ids.node(n as number));
  const group = (n: Value) => enc(world.ids.group(n as number));
  const user = (n: Value) => enc(world.ids.user(n as number));
  const sync = actor.$ === 'Sync';
  const req = (method: string, path: string, pattern: string, body?: unknown) => ({ method, path, pattern: `${method} ${pattern}`, body });
  const scopes = (s: Obj) => (s.$ === 'Some' ? (s.value as number[]).map((n) => world.ids.node(n)) : null);

  switch (cmd.$) {
    case 'Grant': return req('PUT', `/api/nodes/${node(cmd.resource)}/grants/${subjectPath(world, cmd.grantee as Obj)}`, '/api/nodes/:id/grants/:type/:subject', { role: roleName(cmd.role as number) });
    case 'Revoke': return req('DELETE', `/api/nodes/${node(cmd.resource)}/grants/${subjectPath(world, cmd.grantee as Obj)}`, '/api/nodes/:id/grants/:type/:subject');
    case 'Restrict': return req('PUT', `/api/nodes/${node(cmd.resource)}/restriction`, '/api/nodes/:id/restriction');
    case 'Unrestrict': return req('DELETE', `/api/nodes/${node(cmd.resource)}/restriction`, '/api/nodes/:id/restriction');
    case 'Publish': return req('PUT', `/api/nodes/${node(cmd.resource)}/publication`, '/api/nodes/:id/publication');
    case 'Unpublish': return req('DELETE', `/api/nodes/${node(cmd.resource)}/publication`, '/api/nodes/:id/publication');
    case 'CreateLink': {
      const e = cmd.expiry as Obj;

      return req('POST', `/api/nodes/${node(cmd.resource)}/share-links`, '/api/nodes/:id/share-links', e.$ === 'Some' ? { expiresAt: new Date(world.ids.time(e.value as number)).toISOString() } : {});
    }

    case 'RevokeLink': return req('DELETE', `/api/share-links/${enc(world.ids.link(cmd.id as number))}`, '/api/share-links/:id');
    case 'CreateSpace': return req('POST', '/api/spaces', '/api/spaces', { name: `Gate space ${++world.counter}` });
    case 'CreateFolder': return req('POST', '/api/folders', '/api/folders', { parent: world.ids.node(cmd.parent as number), name: `Folder ${++world.counter}` });
    case 'CreatePage': {
      const n = ++world.counter;

      return req('POST', '/api/pages', '/api/pages', { parent: world.ids.node(cmd.parent as number), title: `Page ${n}`, retryKey: ulidLike(n, 'retry') });
    }

    case 'DeleteResource': return req('DELETE', `/api/nodes/${node(cmd.id)}`, '/api/nodes/:id');
    case 'MoveResource': return req('POST', `/api/nodes/${node(cmd.id)}/move`, '/api/nodes/:id/move', { destination: world.ids.node(cmd.destination as number) });
    case 'CreateGroup':
      return sync
        ? req('POST', '/scim/v2/Groups', '/scim/v2/Groups', { externalId: world.ids.group(cmd.id as number), displayName: world.ids.group(cmd.id as number) })
        : req('POST', '/api/groups', '/api/groups', { key: world.ids.group(cmd.id as number), name: world.ids.group(cmd.id as number) });
    case 'RenameGroup':
      return sync
        ? req('PATCH', `/scim/v2/Groups/${group(cmd.group)}`, '/scim/v2/Groups/:key', { Operations: [{ op: 'replace', path: 'displayName', value: cmd.name }] })
        : req('PATCH', `/api/groups/${group(cmd.group)}`, '/api/groups/:key', { name: cmd.name });
    case 'DeleteGroup':
      return sync ? req('DELETE', `/scim/v2/Groups/${group(cmd.group)}`, '/scim/v2/Groups/:key') : req('DELETE', `/api/groups/${group(cmd.group)}`, '/api/groups/:key');
    case 'SetMembers': {
      const members = cmd.members as Obj[];

      return sync
        ? req('PUT', `/scim/v2/Groups/${group(cmd.group)}`, '/scim/v2/Groups/:key', { members: members.map((m) => scimMember(world, m)) })
        : req('PUT', `/api/groups/${group(cmd.group)}/members`, '/api/groups/:key/members', { members: members.map((m) => subjectBody(world, m)) });
    }

    case 'AddMember': case 'RemoveMember': {
      const add = cmd.$ === 'AddMember';

      return sync
        ? req('PATCH', `/scim/v2/Groups/${group(cmd.group)}`, '/scim/v2/Groups/:key', { Operations: [{ op: add ? 'add' : 'remove', path: 'members', value: [scimMember(world, cmd.member as Obj)] }] })
        : req(add ? 'PUT' : 'DELETE', `/api/groups/${group(cmd.group)}/members/${subjectPath(world, cmd.member as Obj)}`, '/api/groups/:key/members/:type/:subject');
    }

    case 'AppointManager': return req('PUT', `/api/groups/${group(cmd.group)}/managers/${user(cmd.user)}`, '/api/groups/:key/managers/:user');
    case 'RemoveManager': return req('DELETE', `/api/groups/${group(cmd.group)}/managers/${user(cmd.user)}`, '/api/groups/:key/managers/:user');
    case 'EnableUser': case 'DisableUser': {
      const disabled = cmd.$ === 'DisableUser';

      return sync
        ? req('PATCH', `/scim/v2/Users/${user(cmd.user)}`, '/scim/v2/Users/:id', { Operations: [{ op: 'replace', path: 'active', value: !disabled }] })
        : req('PATCH', `/api/users/${user(cmd.user)}`, '/api/users/:id', { disabled });
    }

    case 'DeleteUser':
      return sync ? req('DELETE', `/scim/v2/Users/${user(cmd.user)}`, '/scim/v2/Users/:id') : req('DELETE', `/api/users/${user(cmd.user)}`, '/api/users/:id');
    case 'AddAdmin': return req('PATCH', `/api/users/${user(cmd.user)}`, '/api/users/:id', { isAdmin: true });
    case 'RemoveAdmin': return req('PATCH', `/api/users/${user(cmd.user)}`, '/api/users/:id', { isAdmin: false });
    case 'GrantCreator': return req('PUT', `/api/space-creators/${subjectPath(world, cmd.grantee as Obj)}`, '/api/space-creators/:type/:subject');
    case 'RevokeCreator': return req('DELETE', `/api/space-creators/${subjectPath(world, cmd.grantee as Obj)}`, '/api/space-creators/:type/:subject');
    case 'CreateAgent': return req('POST', '/api/agents', '/api/agents', { maximum: roleName(cmd.maximum as number), scopes: scopes(cmd.scopes as Obj) });
    case 'EditAgent': return req('PATCH', `/api/agents/${enc(world.ids.agent(cmd.id as number))}`, '/api/agents/:id', { maximum: roleName(cmd.maximum as number), scopes: scopes(cmd.scopes as Obj) });
    case 'ProvisionUser': return req('POST', '/scim/v2/Users', '/scim/v2/Users', scimUser(world, emailOf(cmd.user as number), cmd.active === true));
    case 'ConvertUser': {
      // The work email of the local account is the join key (rule 99). The
      // payload says active: true, as Entra does. A conversion that says
      // active: false is ConvertUser then DisableUser on the server, so it is
      // no kernel ConvertUser (CONTRACT.md, decision 15).
      const rec = world.users.get(cmd.user as number);

      if (!rec) throw new NotExpressible('a conversion of a user that has no account on the server');

      return req('POST', '/scim/v2/Users', '/scim/v2/Users', scimUser(world, rec.email, true));
    }

    case 'AdminBatch': {
      const changes = (cmd.changes as Obj[]).map((c) => ({
        space: world.ids.node(c.space as number),
        subject: subjectBody(world, c.grantee as Obj),
        role: c.$ === 'SpaceGrant' ? roleName(c.role as number) : 'none',
      }));

      return req('POST', '/api/admin/access/batch', '/api/admin/access/batch', { changes });
    }

    case 'RevokeAgent': return req('DELETE', `/api/agents/${enc(world.ids.agent(cmd.id as number))}`, '/api/agents/:id');
  }

  throw new NotExpressible(`command ${cmd.$}`);
}

