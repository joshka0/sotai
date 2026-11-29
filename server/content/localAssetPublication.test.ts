import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setUpTestSchema } from '../db/testSchema.js';

const pause = vi.hoisted(() => ({bytes:undefined as Buffer|undefined, used:false, ready:undefined as (()=>void)|undefined, released:undefined as Promise<void>|undefined}));

vi.mock('node:fs/promises',async importOriginal => {
  const actual=await importOriginal<typeof import('node:fs/promises')>();

  return {...actual,writeFile:async (...args:Parameters<typeof actual.writeFile>) => {
    const [file,data,options]=args;

    if(!pause.used && Buffer.isBuffer(data) && pause.bytes?.equals(data)) {
      pause.used=true;
      await actual.writeFile(file,data.subarray(0,1),options);
      pause.ready?.();
      await pause.released;

      return actual.writeFile(file,data);
    }

    return actual.writeFile(...args);
  }};
});

const {putAsset,getAsset}=await import('../assets.js');

let cleanup:()=>Promise<void>;

beforeAll(async()=>{vi.stubEnv('ASSET_BACKEND','local');cleanup=await setUpTestSchema();});

afterAll(async()=>{await cleanup();vi.unstubAllEnvs();});

it('a second upload cannot publish the first upload’s partially written blob',async()=>{
  const bytes=Buffer.from(`Complete blob ${randomUUID()}`);
  pause.bytes=bytes;pause.used=false;
  let release!:()=>void;
  pause.released=new Promise<void>(resolve=>{release=resolve;});
  const reached=new Promise<void>(resolve=>{pause.ready=resolve;});
  const first=putAsset(bytes,{filename:'blob.txt',mime:''},null);
  const sha=createHash('sha256').update(bytes).digest('hex');

  try {
    await reached;
    const second=await putAsset(bytes,{filename:'blob.txt',mime:''},null);
    expect(second.sha256).toBe(sha);
    expect((await getAsset(sha))?.data).toEqual(bytes);
  } finally {
    release();await first;
    await fs.rm(path.join(process.cwd(),'data','assets',sha.slice(0,2),sha));
  }
});
