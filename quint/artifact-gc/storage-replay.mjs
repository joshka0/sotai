import { defineDriver,run,stateCheck } from '../state-machines/node_modules/@firfi/quint-connect/dist/simple.js';
import { Pool } from 'pg';
import { mkdtemp,writeFile,readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { setUpTestSchema } from './.build/server/db/testSchema.js';
import * as fixture from './.build/server/fixture.js';
import { query } from './.build/server/db/pool.js';
import { transaction,transactionDb } from './.build/server/authorization/store.js';
import { inSqlTransaction } from './.build/server/db/transactionContext.js';
import { storeArtifactBlob } from './.build/server/htmlArtifactStore.js';
import { deleteContentRow,insertVersion } from './.build/server/content/pageContent.js';
import { readCopyContent,insertCopyContent } from './.build/server/content/copiedContent.js';
const main=process.argv[2]??'StorageRemovers';
const traceDir=await mkdtemp(resolve(tmpdir(),'artifact-storage-traces-'));
const bytes=Buffer.from('<!doctype html><p>one</p>');
const hash=createHash('sha256').update(bytes).digest('hex');
let cleanup,pool,a,b,space,ca,cb,obs,writer,copyWait;
const clients=[],events=[],ids=new Map(),gc=new Map();
function latch() {let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
function norm(rs) {return rs.map(r=>({owner:Number(r.owner),rev:Number(r.rev),hash:Number(r.hash)})).sort((a,b)=>a.owner-b.owner||a.rev-b.rev||a.hash-b.hash);}
async function observe() {
 const rs=await query(`SELECT page_id AS id,0::bigint AS rev,artifact_sha256 AS hash FROM page_content WHERE artifact_sha256 IS NOT NULL
 UNION ALL SELECT page_id AS id,rev,artifact_sha256 AS hash FROM page_versions WHERE artifact_sha256 IS NOT NULL`);
 const bs=await query('SELECT sha256 FROM html_artifact_blobs');
 obs={refs:norm(rs.map(r=>({owner:ids.get(r.id)??-1,rev:r.rev,hash:r.hash===hash?1:-1}))),blobs:bs.map(r=>r.sha256===hash?1:-1).sort()};
}
async function begin() {const c=await pool.connect();clients.push(c);await c.query("BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL statement_timeout='10s'");return c;}
async function launchGc(key,c) {
 let settled=false;
 const promise=c.query('SET CONSTRAINTS ALL IMMEDIATE').then(()=>{settled=true;return null;},e=>{settled=true;return e;});
 gc.set(key,promise);
 const deadline=Date.now()+5000;let blocked=false;
 while(!settled && Date.now()<deadline) {const q=await pool.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[c.processID]);if(q.rows[0]?.wait_event_type==='Lock'){blocked=true;break;}}
 if(!settled && !blocked)throw new Error('ObservationTimeout: trigger neither settled nor blocked');
 events.push({action:'request-gc',key,blocked,settled});
}
async function finishGc(key) {const error=await gc.get(key);gc.delete(key);if(error)throw error;}
const handlers={
 async initStorage() {
  cleanup=await setUpTestSchema();pool=new Pool({connectionString:process.env.DATABASE_URL,options:`-c search_path=${process.env.DB_SCHEMA},public`});
  const actor=await fixture.createUser({email:'storage@example.com',name:'Storage prover',isAdmin:true});
  space=await fixture.createSpace('Storage proof',actor.id);await query('UPDATE instance_settings SET html_artifacts_enabled=true WHERE id=1');
  a=await fixture.uploadFilePage(space.slug,'','one.html','.html',bytes);ids.set(a.id,1);
  if(main==='StorageRemovers'){b=await fixture.duplicatePage(a.id);ids.set(b.id,2);}
 },
 async BeginA(){ca=await begin();},
 async RowA(){await ca.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE',[a.id]);},
 async LinkA(){await deleteContentRow(ca,a.id);},
 async BeginB(){
  if(main!=='StorageWriter'){
   cb=await begin();
   if(main==='StorageCopy'){
    // Invoke the real source-row shell while its purge holds the row.
    copyWait=inSqlTransaction(cb,()=>readCopyContent({id:a.id,kind:'artifact'}),async()=>{}).then(value=>({value}),error=>({error}));
    // Observing its PostgreSQL wait proves that the source guard, not a driver conditional, blocks the copy.
    const until=Date.now()+5000;let blocked=false;
    while(Date.now()<until){const q=await pool.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[cb.processID]);if(q.rows[0]?.wait_event_type==='Lock'){blocked=true;break;}}
    if(!blocked)throw new Error('CopyGuardMismatch: copy did not wait for its locked source');
    events.push({action:'copy-source-wait',blocked});
   }
   return;
  }
  const entered=latch(),upsert=latch(),upserted=latch(),link=latch(),linked=latch(),commit=latch();
  const work=transaction(async()=>{await transactionDb().query("SET LOCAL statement_timeout='10s'");entered.resolve();await upsert.promise;await storeArtifactBlob(bytes);upserted.resolve();
   await link.promise;await insertCopyContent(transactionDb(),'writer-page',space.slug,'writer.html','',{
    body:'',ydoc:null,ydoc_ahead:false,blob_sha256:null,artifact_sha256:hash,properties:''});
   await insertVersion(transactionDb(),'writer-page',1,'');linked.resolve();await commit.promise;});
  work.catch(e=>{entered.resolve(e);upserted.resolve(e);linked.resolve(e);});
  writer={work,upsert,upserted,link,linked,commit};ids.set('writer-page',2);
  const error=await entered.promise;if(error)throw error;
 },
 async UpsertB(){writer.upsert.resolve();const e=await writer.upserted.promise;if(e)throw e;},
 async LinkB(){if(main==='StorageWriter'){writer.link.resolve();const e=await writer.linked.promise;if(e)throw e;}else await deleteContentRow(cb,b.id);},
 async RowB(){
  if(main==='StorageCopy'){
   const result=await copyWait;copyWait=undefined;
   if(!result.error || result.error.status!==404 && result.error.statusCode!==404)throw new Error('CopyGuardMismatch: removed source was not refused with 404');
   await cb.query('ROLLBACK');return;
  }
  await cb.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE',[b.id]);
 },
 async ChooseA(){await launchGc('A',ca);
  if(main==='StorageWriter' && !events.at(-1).blocked)throw new Error('WriterGuardMismatch: GC did not wait for the writer upsert lock');
 },async ChooseB(){await launchGc('B',cb);},
 async LockA(){await finishGc('A');},async LockB(){await finishGc('B');},
 async CheckA(){},async CheckB(){},async DeleteA(){},async DeleteB(){},
 async CommitA(){await ca.query('COMMIT');},
 async CommitB(){if(main==='StorageWriter'){writer.commit.resolve();await writer.work;writer=undefined;}else await cb.query('COMMIT');},
 async IdleStorage(){},
};
const driver=defineDriver(Object.fromEntries(Object.keys(handlers).map(k=>[k,{}])),()=>Object.fromEntries([
 ...Object.entries(handlers).map(([name,fn])=>[name,async()=>{await fn();await observe();events.push({action:name,...obs});}]),['getState',()=>obs]]));
try{
 const result=await run({spec:resolve('quint/artifact-gc/StorageReplay.qnt'),main,init:'initStorage',step:'stepStorage',
  quintBin:resolve('quint/state-machines/node_modules/.bin/quint'),backend:'typescript',nTraces:1,maxSteps:main==='StorageRemovers'?15:main==='StorageWriter'?11:10,seed:'20261114',traceDir,driver,
  stateCheck:stateCheck(raw=>{
   const rs=Object.entries(raw).find(([k])=>k.endsWith('::refs'))?.[1];const bs=Object.entries(raw).find(([k])=>k.endsWith('::blobs'))?.[1];
   if(!rs||!bs)throw new Error('Lifecycle trace lacks storage state');return {refs:norm([...rs]),blobs:[...bs].map(Number).sort()};
  },(a,b)=>JSON.stringify(a)===JSON.stringify(b))});
 console.log(JSON.stringify({main,...result,traceDir,events}));
}finally{
 await writeFile(resolve(traceDir,'observations.json'),JSON.stringify(events,null,2)+'\n');
 // End external blockers before releasing writer latches, including after a guard failure.
 for(const c of clients){await c.query('ROLLBACK').catch(()=>{});c.release();}
 if(writer){writer.upsert.resolve();writer.link.resolve();writer.commit.resolve();await writer.work.catch(()=>{});}
 for(const p of gc.values())await p;
 if(copyWait)await copyWait;
 if(pool)await pool.end();if(cleanup)await cleanup();
}
