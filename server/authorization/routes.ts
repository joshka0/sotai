import { withPersonalDataWrite } from '../auth/personalData.js';
import { assertNotDemo, assertNotDemoAccount } from '../demo.js';
import { removeUserBodySchema } from '../../shared/contracts.js';
import { shareNodeBodySchema, type GrantPerson } from '../../shared/sharing.js';
import { shareNode, assertSharingNodeReachable } from './sharing.js';
import { removeUser } from './removeUser.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import * as K from '../authz/kernel.js';
import type * as T from '../authz/types.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { active, admin } from '../authz/subjects.js';
import { requireIdentity, optionalIdentity } from '../auth/identity.js';
import * as accounts from '../auth/accounts.js';
import * as users from '../auth/store.js';
import * as tokens from '../auth/tokens.js';
import * as S from './store.js';
import * as session from '../auth/session.js';
import { isAgentPath } from '../agentPath.js';
import { requestFrom, requestFor, actorFrom } from './identity.js';
import { spaceOf } from '../authz/tree.js';
import { wire } from './wire.js';
import * as resources from './resources.js';
import { registerScimRoutes } from './scim.js';
import { registerAccessBatch } from './accessBatch.js';
import { registerPersonalSpaces } from './personalSpaces.js';
import { isPersonalSpace } from '../storage.js';
import { mergeByTime, spaceEventTimes, withTimes } from './auditTimes.js';
import { query } from '../db/pool.js';

export const roles = ['none','viewer','commenter','editor','manager'] as const;
const role = z.enum(['viewer','commenter','editor','manager']);
const actions: Record<string,T.Action['$']> = { read:'Read',comment:'Comment',create:'Create',edit:'Edit',move:'MoveContent',delete:'Delete',share:'Share',manage:'Manage',audit:'Audit' };
const types: Record<string,T.ResourceType['$']> = { instance:'InstanceType',space:'SpaceType',folder:'FolderType',page:'PageType' };
function parse<A>(schema:z.ZodType<A>, value:unknown): A { const result=schema.safeParse(value); if (!result.success) S.invalid(); return result.data; }
function params(r:FastifyRequest):Record<string,string> { return r.params as Record<string,string>; }
async function subject(type:string, id:string):Promise<T.Subject> {
  if (type === 'anonymous' && id === '-') return { $:'Anonymous' };
  const tag = { user:'User',group:'Group',agent:'Agent' }[type] as 'User'|'Group'|'Agent'|undefined;
  if (!tag) S.invalid(); return { $:tag, id: await S.id(type as S.IdKind,id) };
}
/** A space's name and how many people its grants let read it and edit it; admin read alone counts as neither. */
async function spaceSummary(state:T.State, spaceNat:number):Promise<{id:string;name:string;people:number;editors:number}> {
  const id=await S.external('node',spaceNat),node=await S.node(id);
  let people=0,editors=0;
  for (const user of await users.listUsers()) {
    const req=await requestFor(user);
    if (K.readAnswer(state,req,spaceNat).$ !== 'Found') continue;
    people++;
    if (K.recheck(state,req,spaceNat) >= roles.indexOf('editor')) editors++;
  }
  return {id,name:node?.name ?? id,people,editors};
}
/**
 * The people the user grants of a node name, for the Access dialog of a manager without the people directory (guest
 * UX B11): the caller already sees these ids, so their names add nothing a manager may not know. Email goes to an
 * instance admin only, who has the directory anyway.
 */
async function grantPeople(grants:unknown, withEmail:boolean):Promise<GrantPerson[]> {
  const ids=Array.isArray(grants) ? [...new Set(grants.flatMap(g=>g && typeof g==='object' && (g as {relation?:{$?:string}}).relation?.$==='GrantUser' && typeof (g as {subject?:unknown}).subject==='string' ? [(g as {subject:string}).subject] : []))] : [];
  const people:GrantPerson[]=[];
  for (const id of ids) {
    const user=await users.findUserById(id);
    if (user) people.push({id,name:user.name,...(withEmail ? {email:user.email} : {})});
  }
  return people;
}
/**
 * The people the audit entries of a space name, as actor or as grantee, for the Access history list (ADR 0047):
 * the reader of the audit already sees these ids. A removed person has no row and stays unnamed. Email goes to an
 * instance admin only.
 */
async function auditPeople(entries:unknown, withEmail:boolean):Promise<GrantPerson[]> {
  const ids=new Set<string>();
  const collect=(v:unknown):void=>{
    if (Array.isArray(v)) { v.forEach(collect); return; }
    if (!v || typeof v!=='object') return;
    const o=v as Record<string,unknown>;
    if ((o.$==='Person' || o.$==='User') && typeof o.id==='string') ids.add(o.id);
    if (o.$==='AdminRead' && typeof o.actor==='string') ids.add(o.actor);
    for (const key of ['user','inviter','admin']) if (typeof o[key]==='string') ids.add(o[key] as string);
    Object.values(o).forEach(collect);
  };
  collect(entries);
  const people:GrantPerson[]=[];
  for (const id of ids) {
    const user=await users.findUserById(id);
    if (user) people.push({id,name:user.name,...(withEmail ? {email:user.email} : {})});
  }
  return people;
}
async function viewAuth(r:FastifyRequest):Promise<void> {
  const identity=await optionalIdentity(r);
  if (!identity && (r.headers.authorization || r.headers.cookie)) throw new S.AuthorizationError(401,'unauthorized');
}
export async function updateUser(actor:T.Actor, userId:string, patch:{disabled?:boolean;isAdmin?:boolean;name?:string;username?:string|null;password?:string}):Promise<unknown> {
  return S.transaction(async()=>{
    const nat=await S.id('user',userId);
    if (patch.disabled !== undefined) await S.apply(actor,{$:patch.disabled?'DisableUser':'EnableUser',user:nat});
    if (patch.isAdmin !== undefined) await S.apply(actor,{$:patch.isAdmin?'AddAdmin':'RemoveAdmin',user:nat});
    const facts=snapshot((await S.current()).state);
    if (flag(facts,{$:'UserDeleted'},nat)) throw new S.AuthorizationError(409,'user_removed');
    if ((patch.name !== undefined || patch.username !== undefined || patch.password !== undefined) && (actor.$ !== 'Person' || !admin(facts,actor.id))) throw new S.AuthorizationError(403,'forbidden');
    if (patch.password !== undefined) await accounts.setPassword(userId,patch.password);
    const user=await users.updateUser(userId,{name:patch.name,username:patch.username,disabled:!active(facts,nat),isAdmin:flag(facts,{$:'Admin'},nat)});
    if (!active(facts,nat)) S.afterCommit(()=>{void accounts.endAllSessions(userId);});
    return user;
  });
}
/** `.agent/**` nodes are for administrators of the space (a share link names its page itself and is not asked). */
async function hiddenAgentNode(r:FastifyRequest,node:S.Node|undefined):Promise<boolean> {
  if (!node || node.type==='space' || !node.space || !isAgentPath(node.path) || (r.query as {share?:string})?.share) return false;
  return !(r.authUser && await session.canAdministerSpace(r.authUser,node.space));
}
export async function registerAuthorizationRoutes(app:FastifyInstance):Promise<void> {
  await app.register(async reads=>{
    reads.addHook('onRequest',viewAuth);
    reads.get('/api/nodes/:id',async r=>{
      const id=params(r).id,nat=await S.id('node',id),req=await requestFrom(r),{state}=await S.current();
      if (K.readAnswer(state,req,nat).$ === 'NotFound') S.missing();
      const node=await S.node(id);
      if (await hiddenAgentNode(r,node)) S.missing();
      const info={id,type:node!.type,role:roles[K.recheck(state,req,nat)],can:Object.fromEntries(Object.entries(actions).map(([name,$])=>[name,K.check(state,req,{$},nat)]))};
      // The share dialog's facts, for callers who may list grants: restriction and who the space admits.
      if (K.listGrants(state,req,nat).$ === 'GrantsNotFound') return info;
      const facts=snapshot(state),spaceNat=spaceOf(1+facts.length,facts,nat);
      return {...info,restricted:flag(facts,{$:'Restricted'},nat),space:await spaceSummary(state,spaceNat)};
    });
    reads.get('/api/nodes',async r=>{
      const q=parse(z.object({type:z.enum(['instance','space','folder','page']),within:z.string().optional(),can:z.enum(['read','comment','create','edit','move','delete','share','manage','audit']).default('read'),share:z.string().optional()}),r.query);
      const answer=K.lookup((await S.current()).state,await requestFrom(r),{$:actions[q.can]},{$:types[q.type]},q.within?{$:'Some',value:await S.id('node',q.within)}:{$:'None'});
      if (answer.$ === 'LookupNotFound') S.missing();
      const ids=await Promise.all(answer.resources.map(n=>S.external('node',n)));
      const nodes=(await S.current()).nodes,shown:string[]=[];
      for (const id of ids) if (!await hiddenAgentNode(r,nodes.find(n=>n.id===id))) shown.push(id);
      return {ids:shown};
    });
    reads.get('/api/nodes/:id/grants',async r=>{
      if (await hiddenAgentNode(r,await S.node(params(r).id))) S.missing();
      const answer=K.listGrants((await S.current()).state,await requestFrom(r),await S.id('node',params(r).id));
      if (answer.$ === 'GrantsNotFound') S.missing();
      const grants=await wire(answer.grants);
      return {grants,people:await grantPeople(grants,r.authUser?.isAdmin===true && r.authUser.disabled!==true)};
    });
    reads.get('/api/nodes/:id/audit',async r=>{
      const id=params(r).id, nat=await S.id('node',id), req=await requestFrom(r), state=(await S.current()).state;
      const audited=K.audit(state,req,nat);
      const entries=withTimes(await wire(audited),audited.length ? spaceEventTimes(state,nat) : []);
      if (!K.check(state,req,{$:'Audit'},nat)) return {entries};
      const reads=await query<{actor_id:string|null;at:Date;meta:{resource:string;path?:string}}>("SELECT actor_id, at, meta FROM audit_log WHERE action='access.admin_read' AND target=$1 ORDER BY at DESC",[id]);
      const all=mergeByTime(reads.map(row=>({$: 'AdminRead',actor:row.actor_id,time:row.at,resource:row.meta.resource,...(row.meta.path ? {path:row.meta.path} : {})})),Array.isArray(entries)?entries:[]);
      return {entries:all,people:await auditPeople(all,r.authUser?.isAdmin===true && r.authUser.disabled!==true)};
    });
    reads.get('/api/agents/:id/audit',async r=>({entries:await wire(K.agentAudit((await S.current()).state,await requestFrom(r),await S.id('agent',params(r).id)))}));
    reads.get('/api/space-directory',async r=>({spaces:await wire(K.spaceDirectory((await S.current()).state,await requestFrom(r)))}));
    reads.get('/api/admin-membership-log',async r=>({entries:await wire(K.adminMembershipAudit((await S.current()).state,await requestFrom(r)))}));
    reads.get('/api/me/groups',async r=>{
      const req=await requestFrom(r),u=req.subject.$ === 'User'?req.subject.id:S.UNKNOWN;
      return {groups:await Promise.all(K.groupNames((await S.current()).state,u).map(g=>S.external('group',g)))};
    });
    reads.get('/api/groups/:key',async r=>{
      const req=await requestFrom(r),answer=K.groupInfo((await S.current()).state,req.subject.$ === 'User'?req.subject.id:S.UNKNOWN,await S.id('group',params(r).key));
      if (answer.$ === 'GroupNotFound') S.missing(); return {members:await wire(answer.members),synced:answer.synced};
    });
  });
  app.delete('/api/users/:id',{onRequest:async(r,reply)=>{
    if (/^Bearer(?:\s|$)/i.test(r.headers.authorization ?? '')) throw new S.AuthorizationError(403,'forbidden');
    await requireIdentity(r,reply);
  }},async(r,reply)=>{
    if (r.identity?.kind !== 'session') throw new S.AuthorizationError(403,'forbidden');
    const body=parse(removeUserBodySchema,r.body ?? {});
    await removeUser(await actorFrom(r),params(r).id,body.confirmSelfRemoval);
    return reply.code(204).send();
  });
  await app.register(async writes=>{
    writes.addHook('onRequest',requireIdentity);
    const command=async(r:FastifyRequest,cmd:T.Command)=>S.transaction(async()=>{
      if (['Grant','Revoke','Restrict','Unrestrict'].includes(cmd.$)) assertNotDemoAccount(r.authUser!,'Changing access');
      if (cmd.$ === 'Grant' || cmd.$ === 'Revoke') await assertSharingNodeReachable(await actorFrom(r), await S.node(params(r).id));
      await S.apply(await actorFrom(r),cmd);
      // A personal space is never published (ADR 0047). Checked after the kernel admitted the command, so a caller
      // without the right learns nothing; the throw rolls the transaction back.
      if (cmd.$ === 'Publish' && await isPersonalSpace(params(r).id)) throw new S.AuthorizationError(409, 'personal_space');
      return {ok:true};
    });
    writes.post('/api/nodes/share', async r => {
      if (r.tokenScopes && !r.tokenScopes.includes('write')) throw new S.AuthorizationError(403, 'forbidden');
      return shareNode(r.authUser!, await actorFrom(r), parse(shareNodeBodySchema, r.body));
    });
    writes.put('/api/nodes/:id/grants/:type/:who',async r=>command(r,{$:'Grant',resource:await S.id('node',params(r).id),grantee:await subject(params(r).type,params(r).who),role:roles.indexOf(parse(z.object({role}),r.body).role)}));
    writes.delete('/api/nodes/:id/grants/:type/:who',async r=>command(r,{$:'Revoke',resource:await S.id('node',params(r).id),grantee:await subject(params(r).type,params(r).who)}));
    for (const [suffix,on,off] of [['restriction','Restrict','Unrestrict'],['publication','Publish','Unpublish']] as const) {
      writes.put(`/api/nodes/:id/${suffix}`,async r=>command(r,{$:on,resource:await S.id('node',params(r).id)}));
      writes.delete(`/api/nodes/:id/${suffix}`,async r=>command(r,{$:off,resource:await S.id('node',params(r).id)}));
    }
    writes.post('/api/nodes/:id/share-links',async(r,reply)=>S.transaction(()=>withPersonalDataWrite(r.authUser!.id,async()=>{
      assertNotDemo('Creating share links');
      const body=parse(z.strictObject({expiresAt:z.iso.datetime({offset:true}).optional()}),r.body===undefined?{}:r.body),nat=await S.fresh('link');
      await S.apply(await actorFrom(r),{$:'CreateLink',resource:await S.id('node',params(r).id),expiry:body.expiresAt?{$:'Some',value:Date.parse(body.expiresAt)}:{$:'None'}});
      const token=randomBytes(32).toString('base64url');
      await S.bind('link',token,nat,{ createdBy:r.authUser!.id, createdAt:new Date().toISOString() });
      reply.status(201);return {id:token,token};
    })));
    writes.delete('/api/share-links/:id',async r=>command(r,{$:'RevokeLink',id:await S.id('link',params(r).id)}));
    writes.post('/api/folders',async(r,reply)=>{const b=parse(z.object({parent:z.string(),name:z.string().trim().min(1),restricted:z.boolean().optional()}),r.body);if(b.restricted)assertNotDemoAccount(r.authUser!,'Changing access');reply.status(201);return resources.createFolder(await actorFrom(r),b.parent,b.name,b.restricted===true);});
    writes.delete('/api/nodes/:id',async r=>{await resources.remove(await actorFrom(r),params(r).id,r.authUser!);return {ok:true};});
    writes.post('/api/nodes/:id/move',async r=>{const b=parse(z.object({destination:z.string()}),r.body);await resources.move(await actorFrom(r),params(r).id,b.destination,r.authUser!);return {ok:true};});
    writes.post('/api/groups',async(r,reply)=>S.transaction(async()=>{
      const b=parse(z.object({key:z.string().min(1),name:z.string().min(1)}),r.body),nat=await S.allocate('group',b.key);
      await S.apply(await actorFrom(r),{$:'CreateGroup',id:nat,synced:false});
      await S.setMetadata('group',b.key,{displayName:b.name}); reply.status(201);return {key:b.key};
    }));
    writes.patch('/api/groups/:key',async r=>S.transaction(async()=>{
      const key=params(r).key,name=parse(z.object({name:z.string()}),r.body).name;
      await S.apply(await actorFrom(r),{$:'RenameGroup',group:await S.id('group',key),name});
      await S.setMetadata('group',key,{displayName:name}); return {ok:true};
    }));
    writes.delete('/api/groups/:key',async r=>command(r,{$:'DeleteGroup',group:await S.id('group',params(r).key)}));
    writes.put('/api/groups/:key/members',async r=>{
      const b=parse(z.object({members:z.array(z.object({type:z.enum(['user','group','agent','anonymous']),id:z.string()}))}),r.body);
      return command(r,{$:'SetMembers',group:await S.id('group',params(r).key),members:await Promise.all(b.members.map(m=>subject(m.type,m.id)))});
    });
    writes.put('/api/groups/:key/members/:type/:who',async r=>command(r,{$:'AddMember',group:await S.id('group',params(r).key),member:await subject(params(r).type,params(r).who)}));
    writes.delete('/api/groups/:key/members/:type/:who',async r=>command(r,{$:'RemoveMember',group:await S.id('group',params(r).key),member:await subject(params(r).type,params(r).who)}));
    writes.put('/api/groups/:key/managers/:user',async r=>command(r,{$:'AppointManager',group:await S.id('group',params(r).key),user:await S.id('user',params(r).user)}));
    writes.delete('/api/groups/:key/managers/:user',async r=>command(r,{$:'RemoveManager',group:await S.id('group',params(r).key),user:await S.id('user',params(r).user)}));
    writes.put('/api/space-creators/:type/:who',async r=>command(r,{$:'GrantCreator',grantee:await subject(params(r).type,params(r).who)}));
    writes.delete('/api/space-creators/:type/:who',async r=>command(r,{$:'RevokeCreator',grantee:await subject(params(r).type,params(r).who)}));
    writes.post('/api/agents',async(r,reply)=>S.transaction(async()=>{
      assertNotDemo('Creating API tokens');
      const b=parse(z.object({maximum:role,scopes:z.array(z.string()).nullable()}),r.body),nat=await S.fresh('agent');
      await S.apply(await actorFrom(r),{$:'CreateAgent',maximum:roles.indexOf(b.maximum),scopes:b.scopes===null?{$:'None'}:{$:'Some',value:await Promise.all(b.scopes.map(n=>S.id('node',n)))}});
      const created=await tokens.createCredential(r.authUser!.id,'Agent');await S.bind('agent',created.id,nat);reply.status(201);return created;
    }));
    writes.patch('/api/agents/:id',async r=>{
      const b=parse(z.object({maximum:role,scopes:z.array(z.string()).nullable()}),r.body);
      return command(r,{$:'EditAgent',id:await S.id('agent',params(r).id),maximum:roles.indexOf(b.maximum),scopes:b.scopes===null?{$:'None'}:{$:'Some',value:await Promise.all(b.scopes.map(n=>S.id('node',n)))}});
    });
    writes.delete('/api/agents/:id',async r=>command(r,{$:'RevokeAgent',id:await S.id('agent',params(r).id)}));
  });
  await registerAccessBatch(app);
  await registerPersonalSpaces(app);
  await registerScimRoutes(app);
}
