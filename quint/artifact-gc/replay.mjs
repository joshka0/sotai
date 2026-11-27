import { defineDriver, run, stateCheck } from '../state-machines/node_modules/@firfi/quint-connect/dist/simple.js';
import { Pool } from 'pg';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { setUpTestSchema } from './.build/server/db/testSchema.js';
import * as fixture from './.build/server/fixture.js';
import { query } from './.build/server/db/pool.js';
import { transaction } from './.build/server/authorization/store.js';
import { storeArtifactBlob } from './.build/server/htmlArtifactStore.js';
import { writeFilePageBytes } from './.build/server/content/binaryPages.js';
import { replaceFilePage } from './.build/server/filePages.js';
import { deleteContentRow, insertVersion } from './.build/server/content/pageContent.js';
import { insertCopyContent } from './.build/server/content/copiedContent.js';
import { restoreTrashItem, purgeTrashItem } from './.build/server/trash/service.js';

const main = process.argv[2] ?? 'LifecycleReplay';
const traces = Number(process.env.ARTIFACT_TRACES ?? 1);
const bytes = [Buffer.from('<!doctype html><p>one</p>'), Buffer.from('<!doctype html><p>two</p>')];
const hashes = bytes.map(b => createHash('sha256').update(b).digest('hex'));
const traceDir = await mkdtemp(resolve(tmpdir(), 'artifact-quint-traces-'));
const bindingPaths = ['db/migrations/078_html_artifacts.sql','db/migrations/079_page_version_ownership.sql',
  'server/htmlArtifactStore.ts','server/trash/restoreRows.ts','server/content/pageContent.ts',
  'server/content/copiedContent.ts','server/content/binaryPages.ts','server/trash/service.ts','server/authorization/store.ts'];
const binding = await Promise.all(bindingPaths.map(async source => {
  const artifact = source.replace(/\.ts$/,'.js');
  const digest = async path => createHash('sha256').update(await readFile(path)).digest('hex');
  return {source,sourceSha:await digest(resolve(source)),artifact,artifactSha:await digest(resolve('quint/artifact-gc/.build',artifact))};
}));
const results = [];
const connections = [];
let cleanup;
let gatePool;
let pending;
let heldWriter;
let obs;
let actor, space, a, b, restored, trash;
let savedHistory = [];
const ids = new Map();
const names = ['init','Upload','Rewrite','Copy','Trash','Restore','PurgeCopy','PurgeRestored','OrphanUpload','Rollback',
  'SpaceUpload','SpaceTrash','SpacePurge','RemoveA','RemoveB','FlushA','StartFlushB','CommitA','FinishFlushB','CommitB',
  'StartWriter','CommitWriter','CommitDelete','CancelB',
  'TouchA','StartReplace','CommitTouchA','FinishReplace','TouchB','StartWriteBytes','CommitTouchB','FinishWriteBytes','Idle'];
const author = { name: 'Prover', email: 'prover@example.com' };
const norm = rs => rs.map(r => ({owner:Number(r.owner),rev:Number(r.rev),hash:Number(r.hash)}))
  .sort((a,b)=>a.owner-b.owner || a.rev-b.rev || a.hash-b.hash);
async function observe() {
  const rs = await query(`SELECT page_id AS id,0::bigint AS rev,artifact_sha256 AS hash FROM page_content WHERE artifact_sha256 IS NOT NULL
    UNION ALL SELECT page_id AS id,rev,artifact_sha256 AS hash FROM page_versions WHERE artifact_sha256 IS NOT NULL`);
  const bs = await query('SELECT sha256 FROM html_artifact_blobs');
  obs = {refs:norm(rs.map(r=>({owner:ids.get(r.id) ?? -1,rev:r.rev,hash:hashes.indexOf(r.hash)+1}))),
    blobs:bs.map(r=>hashes.indexOf(r.sha256)+1).sort()};
}
async function history(id) {
  return query('SELECT id,rev,artifact_sha256,created_at,properties FROM page_versions WHERE page_id=$1 ORDER BY rev',[id]);
}
async function trashFor(id) { return (await query('SELECT id FROM trash_items WHERE page_id=$1',[id]))[0].id; }
async function remove(client,id) { await client.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE',[id]); await deleteContentRow(client,id); }
async function touchPage(client,id) {
  await client.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE',[id]);
  await client.query('UPDATE page_content SET properties=$2 WHERE page_id=$1',[id,'owner: parallel-editor\n']);
}
async function startBlockedWrite(actionName,client,sha256,startWrite) {
  let settled=false;
  pending={promise:startWrite().then(value=>{settled=true; return {ok:true,value};},error=>{settled=true; return {ok:false,error};})};
  const holderPid=client.processID;
  const deadline=Date.now()+5000;
  let blocked=false;
  while (!settled && Date.now()<deadline) {
    const q=await gatePool.query(
      'SELECT pid FROM pg_stat_activity WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid))',
      [holderPid],
    );
    if (q.rows.length>0) { blocked=true; break; }
    await new Promise(r=>setTimeout(r,10));
  }
  if (!blocked) {
    if (settled) {
      const outcome=await pending.promise; pending=undefined;
      if (!outcome.ok) throw outcome.error;
      throw new Error(`LockWaitMismatch: ${actionName} finished without waiting on locked page`);
    }
    throw new Error(`ObservationTimeout: ${actionName} neither blocked on page nor settled`);
  }
  const holderWait=await gatePool.query('SELECT pg_blocking_pids($1) AS pids',[holderPid]);
  if ((holderWait.rows[0]?.pids?.length ?? 0)>0)
    throw new Error(`LockCycleDetected: touch session blocked by ${JSON.stringify(holderWait.rows[0].pids)}`);
  const probe=await gatePool.connect();
  try {
    await probe.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    const r=await probe.query('SELECT 1 FROM html_artifact_blobs WHERE sha256=$1 FOR UPDATE NOWAIT',[sha256]);
    if (r.rowCount!==1) throw new Error(`StateMismatchError: expected artifact blob row for ${sha256}`);
  } catch (err) {
    if (err?.code==='55P03')
      throw new Error(`LockOrderMismatch: waiting writer holds blob lock before page lock (${err.message})`);
    throw err;
  } finally {
    await probe.query('ROLLBACK').catch(()=>{});
    probe.release();
  }
  results.push({action:actionName,blocked,blobAvailable:true,cycleDetected:false});
}
async function finishBlockedWrite(pageId,checkResult) {
  const outcome=await pending.promise; pending=undefined;
  if (!outcome.ok) throw outcome.error;
  checkResult(outcome.value);
  const content=await query('SELECT rev::int AS rev,properties,artifact_sha256 FROM page_content WHERE page_id=$1',[pageId]);
  if (content[0]?.rev!==2 || content[0]?.properties!=='owner: parallel-editor\n' || content[0]?.artifact_sha256!==hashes[0])
    throw new Error(`StateMismatchError: unexpected page_content after concurrent replace: ${JSON.stringify(content[0])}`);
  const versions=await history(pageId);
  if (versions.length!==2 || versions.some(v=>v.artifact_sha256!==hashes[0]))
    throw new Error(`StateMismatchError: unexpected page_versions after concurrent replace: ${JSON.stringify(versions)}`);
}
function deferred() { let resolve; const promise=new Promise(r=>{resolve=r;}); return {promise,resolve}; }
async function begin() {
  const client=await gatePool.connect(); connections.push(client);
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL statement_timeout='10s'");
  return client;
}
let ca, cb;
async function setup() {
  cleanup=await setUpTestSchema();
  gatePool=new Pool({connectionString:process.env.DATABASE_URL,options:`-c search_path=${process.env.DB_SCHEMA},public`});
  actor=await fixture.createUser({email:'prover@example.com',name:'Prover',isAdmin:true});
  space=await fixture.createSpace('Artifact proof',actor.id);
  await query('UPDATE instance_settings SET html_artifacts_enabled=true WHERE id=1');
  if (main!=='LifecycleReplay') {
    a=await fixture.uploadFilePage(space.slug,'','one.html','.html',bytes[0]); ids.set(a.id,1);
    b=await fixture.duplicatePage(a.id); ids.set(b.id,2);
    ca=await begin(); cb=await begin();
  }
}
async function dispose() {
  if (heldWriter) heldWriter.release.resolve();
  if (heldWriter) await heldWriter.work.catch(()=>{});
  for (const c of connections.splice(0)) { await c.query('ROLLBACK').catch(()=>{}); c.release(); }
  if (pending) await pending.promise;
  pending=undefined;
  if (gatePool) await gatePool.end();
  gatePool=undefined;
  if (cleanup) await cleanup();
  cleanup=undefined;
}
const handlers={
  async init() { await setup(); },
  async Upload() { a=await fixture.uploadFilePage(space.slug,'','one.html','.html',bytes[0]); ids.set(a.id,1); },
  async Rewrite() { await writeFilePageBytes(a.id,bytes[1]); },
  async Copy() { b=await fixture.duplicatePage(a.id); ids.set(b.id,2); },
  async Trash() { await fixture.deletePage(a.id,actor.id); trash=await trashFor(a.id); savedHistory=await history(a.id); },
  async Restore() {
    restored=await restoreTrashItem(actor,trash); ids.set(restored.pageId,3);
    const now=await history(restored.pageId);
    const old=await history(a.id);
    if (old.length || JSON.stringify(now.slice(0,-1))!==JSON.stringify(savedHistory))
      throw new Error('HistoryMismatch: restore lost or changed earlier version identities, hashes, timestamps or properties');
  },
  async PurgeCopy() { await fixture.deletePage(b.id,actor.id); await purgeTrashItem(actor,await trashFor(b.id)); },
  async PurgeRestored() { await fixture.deletePage(restored.pageId,actor.id); await purgeTrashItem(actor,await trashFor(restored.pageId)); },
  async OrphanUpload() { await transaction(()=>storeArtifactBlob(bytes[0])); },
  async Rollback() {
    const sentinel=new Error('rollback witness');
    try { await transaction(async()=>{await storeArtifactBlob(bytes[0]); throw sentinel;}); }
    catch (e) {if (e!==sentinel) throw e;}
  },
  async SpaceUpload() { a=await fixture.uploadFilePage(space.slug,'','space.html','.html',bytes[0]); ids.set(a.id,4); },
  async SpaceTrash() { await fixture.deleteSpace(space.slug,actor.id); trash=await trashFor(space.slug); },
  async SpacePurge() { await purgeTrashItem(actor,trash); },
  async RemoveA() { await remove(ca,a.id); },
  async RemoveB() { await remove(cb,b.id); },
  async FlushA() { await ca.query('SET CONSTRAINTS ALL IMMEDIATE'); },
  async StartFlushB() {
    let settled=false;
    pending={promise:cb.query('SET CONSTRAINTS ALL IMMEDIATE').then(()=>{settled=true; return null;},e=>{settled=true; return e;})};
    const pid=cb.processID;
    const deadline=Date.now()+5000;
    let blocked=false;
    while (!settled && Date.now()<deadline) {
      const q=await gatePool.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[pid]);
      if (q.rows[0]?.wait_event_type==='Lock') {blocked=true;break;}
    }
    if (!blocked && !settled) throw new Error('ObservationTimeout: GC neither blocked nor settled');
    results.push({action:'StartFlushB',blocked,settled});
  },
  async CommitA() { await ca.query('COMMIT'); },
  async FinishFlushB() { const error=await pending.promise; pending=undefined; if(error) throw error; },
  async CommitB() { await cb.query('COMMIT'); },
  async CancelB() { await cb.query('ROLLBACK'); },
  async StartWriter() {
    const ready=deferred(), release=deferred();
    const work=transaction(async()=>{await storeArtifactBlob(bytes[0]); ready.resolve(); await release.promise;
      // This is a real authorization transaction. The writer's upsert and reference share its client.
      const db=(await import('./.build/server/authorization/store.js')).transactionDb();
      await insertCopyContent(db,'writer-page',space.slug,'writer.html','',{
        body:'',ydoc:null,ydoc_ahead:false,blob_sha256:null,artifact_sha256:hashes[0],properties:''});
      await insertVersion(db,'writer-page',1,'');
    });
    work.catch(e=>ready.resolve(e));
    const error=await ready.promise; if(error) throw error;
    heldWriter={release,work}; ids.set('writer-page',3);
  },
  async CommitWriter() { heldWriter.release.resolve(); await heldWriter.work; heldWriter=undefined; },
  async CommitDelete() { await cb.query('COMMIT'); },
  async TouchA() { await touchPage(ca,a.id); },
  async StartReplace() { await startBlockedWrite('StartReplace',ca,hashes[0],()=>replaceFilePage(a.id,'.html',bytes[0],author)); },
  async CommitTouchA() { await ca.query('COMMIT'); },
  async FinishReplace() {
    await finishBlockedWrite(a.id,res=>{
      if (res?.meta?.id!==a.id || res?.previousRev!==1 || res?.pathChanged!==false)
        throw new Error(`StateMismatchError: unexpected replaceFilePage result: ${JSON.stringify(res)}`);
    });
  },
  async TouchB() { await touchPage(cb,b.id); },
  async StartWriteBytes() { await startBlockedWrite('StartWriteBytes',cb,hashes[0],()=>writeFilePageBytes(b.id,bytes[0])); },
  async CommitTouchB() { await cb.query('COMMIT'); },
  async FinishWriteBytes() {
    await finishBlockedWrite(b.id,res=>{
      if (res?.id!==b.id)
        throw new Error(`StateMismatchError: unexpected writeFilePageBytes result: ${JSON.stringify(res)}`);
    });
  },
  async Idle() {},
};
const driver=defineDriver(Object.fromEntries(names.map(n=>[n,{}])),()=>Object.fromEntries([
  ...Object.entries(handlers).map(([name,fn])=>[name,async()=>{await fn(); await observe(); results.push({action:name,...obs});}]),
  ['getState',()=>obs],
]));
try {
  // Each process replays one trace, so its production authorization cache belongs to one disposable schema.
  if (traces!==1) throw new Error('Run one trace per process; use check.py repeats for fresh production caches');
  const maxStepsByMain = new Map([['LifecycleReplay', 12], ['WriterReplay', 9], ['TouchReplaceReplay', 8]]);
  const result=await run({spec:resolve('quint/artifact-gc/Replay.qnt'),main,driver,
    quintBin:resolve('quint/state-machines/node_modules/.bin/quint'),backend:'typescript',
    nTraces:1,maxSteps:maxStepsByMain.get(main) ?? 7,seed:'20261114',traceDir,
    stateCheck:stateCheck(raw=>{
      const refs=Object.entries(raw).find(([k])=>k.endsWith('::refs')||k==='refs')?.[1];
      const blobs=Object.entries(raw).find(([k])=>k.endsWith('::blobs')||k==='blobs')?.[1];
      if(!refs||!blobs) throw new Error('Trace lacks storage state');
      return {refs:norm([...refs]),blobs:[...blobs].map(Number).sort()};
    },(spec,impl)=>JSON.stringify(spec)===JSON.stringify(impl))});
  console.log(JSON.stringify({main,...result,traceDir,binding,results}));
} finally {
  await writeFile(resolve(traceDir,'binding.json'),JSON.stringify(binding,null,2)+'\n');
  await writeFile(resolve(traceDir,'observations.json'),JSON.stringify(results,null,2)+'\n');
  await dispose();
}
