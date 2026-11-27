import JSZip from 'jszip';
import * as collab from '../collab.js';
import * as storage from '../storage.js';
import { query } from '../db/pool.js';
import { getAsset } from '../assets.js';
import { publicUrlOrOrigin } from '../publicUrl.js';
import { notFound } from '../errors.js';

/** One database snapshot selects the paths and immutable blob references. */
export async function buildSpaceZip(space: string): Promise<Buffer> {
  const entries=await storage.listEntries(space);
  const appUrl = publicUrlOrOrigin('');
  await Promise.all(entries.map(e=>collab.flushDoc(e.id)));

  const rows=await query<{path:string;body:string|null;sha256:string|null;updated_at:Date}>(
    `SELECT CASE WHEN p.kind='artifact' THEN c.path||'.md' ELSE c.path END AS path,
       CASE WHEN p.kind='artifact' THEN '# '||p.title||E'\n\n['||p.title||']('||$2||'/s/'||p.space_slug||'/p/'||p.id||')' ELSE c.body END AS body,
       c.blob_sha256 AS sha256,c.updated_at FROM page_content c JOIN pages_index p ON p.id=c.page_id WHERE c.space_slug=$1 AND NOT c.deleted
     UNION ALL SELECT '.sotai/'||c.path||'.props.yaml',c.properties,NULL,c.updated_at FROM page_content c JOIN pages_index p ON p.id=c.page_id WHERE c.space_slug=$1 AND NOT c.deleted AND c.properties<>''
     UNION ALL SELECT path,NULL,sha256,mtime FROM space_files WHERE space_slug=$1 AND NOT deleted
     UNION ALL SELECT '.sotai/'||name,content,NULL,now() FROM space_settings WHERE space_slug=$1`,[space,appUrl]);

  const zip=new JSZip();

  for(const row of rows) {
    const bytes=row.sha256 ? (await getAsset(row.sha256))?.data : Buffer.from(row.body ?? '');

    if(!bytes) throw notFound('asset');
    zip.file(row.path,bytes,{date:new Date(row.updated_at)});
  }

  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});
}
