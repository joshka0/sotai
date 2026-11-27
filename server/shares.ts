import { getEntry } from './storage.js';
import { withPersonalDataWrite } from './auth/personalData.js';
/** Share-link presentation over the authorization log. There are no legacy ACL reads. */
import { randomBytes } from 'node:crypto';
import type { ShareLinkInfo, ShareLinkMode } from '../shared/contracts.js';
import type { ManagedShareLink } from '../shared/managedShareLink.js';
import { query } from './db/pool.js';
import { decision } from './authz/commands.js';
import { alive } from './authz/tree.js';
import { unexpired } from './authz/anonymous.js';
import { actorFor } from './authorization/identity.js';
import { publicUrlOrOrigin } from './publicUrl.js';
import * as S from './authorization/store.js';
import { requestFor } from './authorization/identity.js';
import { snapshot } from './authz/replay.js';
import { field, numberValue, flag } from './authz/facts.js';
import { linkAccess } from './authz/anonymous.js';

function info(id:S.Id, origin:string):ShareLinkInfo {
  const url=`${publicUrlOrOrigin(origin)}/share/${id.id}`;
  return {id:id.id,mode:'view',url,mdUrl:`${url}.md`,createdAt:String(id.metadata.createdAt??''),createdBy:String(id.metadata.createdBy??''),includeChildren:true};
}
export async function listSharesForPage(pageId:string,origin:string):Promise<ShareLinkInfo[]> {
  const {ids,state}=await S.current(),facts=snapshot(state),nat=await S.id('node',pageId);
  return ids.filter(i=>i.kind==='link'&&!flag(facts,{$:'LinkRevoked'},i.nat)&&numberValue(field(facts,{$:'LinkTarget'},i.nat))===nat).map(i=>info(i,origin));
}
/** Every live link (not revoked, not expired, page not deleted) that the revoke rule lets this person revoke, newest first. */
export async function listRevocableShares(user:{id:string},origin:string):Promise<ManagedShareLink[]> {
  const {ids,state}=await S.current(),facts=snapshot(state),actor=await actorFor(user),now=Date.now();
  const live=ids.filter(i=>{
    if(i.kind!=='link'||flag(facts,{$:'LinkRevoked'},i.nat))return false;
    const target=field(facts,{$:'LinkTarget'},i.nat);
    return target.$==='Some'&&alive(facts,numberValue(target))&&unexpired(field(facts,{$:'LinkExpiry'},i.nat),now)
      &&decision(facts,actor,{$:'RevokeLink',id:i.nat},now).$==='Permit';
  });
  const links=await Promise.all(live.map(async i=>{
    const target=numberValue(field(facts,{$:'LinkTarget'},i.nat));
    return {id:i,pageId:await S.external('node',target),expiry:field(facts,{$:'LinkExpiry'},i.nat),works:linkAccess(facts,now,{$:'Some',value:i.nat},target)};
  }));
  if(!links.length)return [];
  const pages=new Map((await query<{id:string;title:string;space:string;space_name:string}>(
    'SELECT p.id, p.title, p.space_slug AS space, s.name AS space_name FROM pages_index p JOIN spaces s ON s.slug = p.space_slug WHERE p.id = ANY($1)',[links.map(l=>l.pageId)])).map(r=>[r.id,r]));
  const creatorIds=[...new Set(links.map(l=>String(l.id.metadata.createdBy??'')).filter(Boolean))];
  const names=new Map((await query<{id:string;name:string}>('SELECT id::text, name FROM users WHERE id::text = ANY($1)',[creatorIds])).map(r=>[r.id,r.name]));
  return links.flatMap(l=>{
    const page=pages.get(l.pageId);
    if(!page)return [];
    const base=info(l.id,origin);
    return [{...base,page:{id:page.id,title:page.title,space:page.space,spaceName:page.space_name},createdByName:names.get(base.createdBy)??'',
      expiresAt:l.expiry.$==='Some'?new Date(numberValue(l.expiry)).toISOString():null,works:l.works}];
  }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function createShareLink(pageId:string,createdBy:string,mode:ShareLinkMode,origin:string,_includeChildren=true):Promise<ShareLinkInfo> {
  if(mode!=='view' || (await getEntry(pageId))?.kind === 'artifact')S.invalid();
  return S.transaction(()=>withPersonalDataWrite(createdBy,async()=>{
    const nat=await S.fresh('link');
    await S.apply({$:'Person',id:await S.id('user',createdBy)},{$:'CreateLink',resource:await S.id('node',pageId),expiry:{$:'None'}});
    const id=randomBytes(32).toString('base64url'),metadata={createdBy,createdAt:new Date().toISOString()};
    await S.bind('link',id,nat,metadata);return info({kind:'link',id,nat,metadata},origin);
  }));
}
export interface ResolvedShare {id:string;pageId:string;mode:ShareLinkMode;includeChildren:boolean}
/** A share guest is anonymous: no identity resolution refreshed the state, so this lookup does (a link another replica created). */
export async function resolveShareToken(token:string):Promise<ResolvedShare|undefined> {
  await S.refresh();
  const {state}=await S.current(),facts=snapshot(state),link=await S.id('link',token);
  const target=field(facts,{$:'LinkTarget'},link);
  if(target.$==='None')return undefined;
  if(!linkAccess(facts,Date.now(),{$:'Some',value:link},target.value))return undefined;
  return {id:token,pageId:await S.external('node',target.value),mode:'view',includeChildren:true};
}
export interface ShareForRevoke {createdBy:string;pageId:string}
export async function getShareForRevoke(id:string):Promise<ShareForRevoke|undefined> {
  const facts=snapshot((await S.current()).state),nat=await S.id('link',id),target=field(facts,{$:'LinkTarget'},nat),creator=field(facts,{$:'LinkCreator'},nat);
  if(target.$==='None'||creator.$==='None'||flag(facts,{$:'LinkRevoked'},nat))return undefined;
  return {createdBy:await S.external('user',creator.value),pageId:await S.external('node',target.value)};
}
export async function revokeShare(id:string,actorId?:string):Promise<void> {
  if(!actorId)S.invalid();
  await S.transaction(async()=>S.apply({$:'Person',id:await S.id('user',actorId)},{$:'RevokeLink',id:await S.id('link',id)}));
}
