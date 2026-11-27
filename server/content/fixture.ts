import { moveContentPaths } from './moveContent.js';
import { readStoredFile } from './storedFiles.js';
/**
 * Test fixtures enter the content store directly, without a disk tree or scan.
 * Each fixture write ends with the index converged: the sweeper resolves the
 * links that its structural change left stale (ADR 0025 R3), and tests do not
 * run the sweeper's timer.
 */
import { sweepIndex } from '../testWait.js';
import path from 'node:path';
import { ulid } from 'ulidx';
import { query } from '../db/pool.js';
import { noteSpaceChange, transaction, transactionDb } from '../authorization/store.js';
import { putAsset } from '../assets.js';
import { admitIndexedPages } from '../fixture.js';
import { getEntryIdByExactPath, requireEntry } from '../storage.js';
import { indexNewTextPages } from './newTextPages.js';
import { writePageContent } from './pageContent.js';
import { writeFrontmatterKeys } from '../frontmatter.js';
import { uploadFilePage } from './binaryPages.js';

export async function textPage(space: string, relPath: string, text: string, id?: string): Promise<string> {
  return converged(() => transaction(async () => {
    const existing = await getEntryIdByExactPath(space, relPath);
    const pageId = existing ?? id ?? /^id:[ \t]+([A-Za-z0-9_-]+)\r?$/m.exec(text)?.[1] ?? ulid();
    const body = relPath.endsWith('.md') ? writeFrontmatterKeys(text, new Map([['id', {set: pageId}]])) : text;

    if (existing) {
      await writePageContent(transactionDb(), existing, () => ({body, version:true}));
    } else {
      await indexNewTextPages(space, [{id:pageId,relPath,text:body}]);
    }

    await admitIndexedPages(space);

    return pageId;
  }));
}

async function converged<T>(write: () => Promise<T>): Promise<T> {
  const result = await write();
  await sweepIndex();

  return result;
}

export async function binaryPage(space: string, rel: string, data: Buffer): Promise<string> {
  return converged(() => transaction(async () => {
    const parent=path.posix.dirname(rel);
    const page=await uploadFilePage(space,parent==='.'?'':parent,path.posix.basename(rel),path.posix.extname(rel),data);

    if(page.path!==rel) await moveContentPaths([{pageId:page.id,space,path:rel}]);
    await admitIndexedPages(space);

    return page.id;
  }));
}

export async function treeFile(space: string, rel: string, data: string | Buffer): Promise<void> {
  await converged(() => transaction(async () => {
    const bytes=Buffer.isBuffer(data)?data:Buffer.from(data);
    const asset=await putAsset(bytes,{filename:rel,mime:''},null);
    await query(`INSERT INTO space_files(space_slug,path,size,mtime,sha256) VALUES($1,$2,$3,now(),$4)
      ON CONFLICT(space_slug,path) DO UPDATE SET size=EXCLUDED.size,mtime=EXCLUDED.mtime,sha256=EXCLUDED.sha256`,[space,rel,bytes.length,asset.sha256]);
    noteSpaceChange(space);
  }));
}

export async function setting(space: string, name: string, content: string): Promise<void> {
  await query(`INSERT INTO space_settings(space_slug,name,content) VALUES($1,$2,$3)
    ON CONFLICT(space_slug,name) DO UPDATE SET content=EXCLUDED.content`,[space,name,content]);
}

export async function readStoredText(space: string, rel: string): Promise<string> {
  return (await readStoredFile(space,rel)).toString('utf8');
}

export async function folder(space: string, rel: string): Promise<void> {
  const { parentFor }=await import('../authorization/resources.js');
  const { fixtureActor }=await import('../fixture.js');
  await transaction(async ()=>{await parentFor({space,parentPath:rel},fixtureActor());});
}

export async function readSetting(space: string, name: string): Promise<{content:string}|null> {
  const rows=await query<{content:string}>('SELECT content FROM space_settings WHERE space_slug=$1 AND name=$2',[space,name]);

  return rows[0] ?? null;
}
