#!/usr/bin/env python3
"""Plant one fault, execute its built artifact, restore exact bytes, then require green."""
from pathlib import Path
import hashlib,json,os,subprocess,sys,tempfile,time
root=Path(__file__).resolve().parents[2]
packet=root/'quint/artifact-gc'
out=Path(os.environ.get('ARTIFACT_OUT',str(Path(tempfile.gettempdir())/'artifact-quint-evidence')))
out.mkdir(parents=True,exist_ok=True)
if not os.environ.get('DATABASE_URL'): raise SystemExit('DATABASE_URL must name the disposable PostgreSQL')
cases=[
 ('writer-no-lock','server/htmlArtifactStore.ts',
  'ON CONFLICT (sha256) DO UPDATE SET sha256=EXCLUDED.sha256',
  'ON CONFLICT (sha256) DO NOTHING','StorageWriter','WriterGuardMismatch'),
 ('ignore-versions','db/migrations/078_html_artifacts.sql',
  '    AND NOT EXISTS (SELECT 1 FROM page_versions v WHERE v.artifact_sha256=b.sha256);',
  '    ;','LifecycleReplay','page_versions_artifact_sha256_fkey'),
 ('no-gc-lock','db/migrations/078_html_artifacts.sql',
  '  PERFORM 1 FROM html_artifact_blobs WHERE sha256=target_sha FOR UPDATE;',
  '  NULL;','StorageRemovers','StateMismatchError'),
 ('gc-history-any-page','db/migrations/078_html_artifacts.sql',
  '    AND NOT EXISTS (SELECT 1 FROM page_versions v WHERE v.artifact_sha256=b.sha256);',
  '    AND NOT EXISTS (SELECT 1 FROM page_versions v);','StorageRemovers','StateMismatchError'),
 ('old-history-id','server/trash/restoreRows.ts',
  "    await query('UPDATE page_versions SET page_id=$2 WHERE page_id=$1', [saved.page_id, id]);",
  '    // Plant: the old owner FK cascades history when old content is deleted.',
  'LifecycleReplay','HistoryMismatch'),
 ('blob-before-page','server/content/binaryPages.ts',
  "    const row = await queryOne<{ path: string; space_slug: string; rev: string; body: string; deleted: boolean }>(\n"
  "      'SELECT path, space_slug, rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE', [id]);\n\n"
  "    if (!row || row.deleted) throw notFound('page');\n"
  "    const blob = await newBlob();",
  "    const blob = await newBlob();\n"
  "    const row = await queryOne<{ path: string; space_slug: string; rev: string; body: string; deleted: boolean }>(\n"
  "      'SELECT path, space_slug, rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE', [id]);\n\n"
  "    if (!row || row.deleted) throw notFound('page');",
  'TouchReplaceReplay','LockOrderMismatch'),
]
if len(sys.argv)>1: cases=[c for c in cases if c[0] in sys.argv[1:]]
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def prepare(path):
 if path.endswith('.sql'):
  import shutil
  shutil.copyfile(root/path,packet/'.build'/path)
 else:
  p=subprocess.run(['sh',str(packet/'build.sh')],cwd=root,capture_output=True,text=True)
  if p.returncode: raise RuntimeError('build failed: '+p.stdout+p.stderr)
def replay(name,main):
 command=['node',str(packet/('storage-replay.mjs' if main.startswith('Storage') else 'replay.mjs')),main]
 started=time.monotonic()
 p=subprocess.run(command,cwd=root,capture_output=True,text=True,timeout=240)
 output=p.stdout+p.stderr
 (out/(name+'.log')).write_text(output)
 return p,output,round(time.monotonic()-started,3)
receipt=packet/'evidence/plants.json'
rows=json.loads(receipt.read_text()) if receipt.exists() else []
for name,path,old,new,main,signature in cases:
 source=root/path
 original=source.read_bytes()
 text=original.decode()
 if text.count(old)!=1: raise SystemExit(f'{name}: source match is not unique')
 before=sha(source)
 baseline,baseout,baseline_seconds=replay(name+'-before',main)
 if baseline.returncode: raise SystemExit(f'{name}: baseline failed, see {out}')
 row=dict(name=name,path=path,sourceBefore=before,beforeExit=baseline.returncode,beforeSeconds=baseline_seconds)
 try:
  source.write_text(text.replace(old,new))
  prepare(path)
  artifact=packet/'.build'/path.replace('.ts','.js')
  row.update(artifact=str(artifact.relative_to(root)),artifactSha=sha(artifact),sourcePlant=sha(source))
  red,output,red_seconds=replay(name+'-red',main)
  row.update(redExit=red.returncode,redSeconds=red_seconds,signature=signature,detected=red.returncode!=0 and signature in output)
 finally:
  source.write_bytes(original)
  prepare(path)
  row.update(sourceRestored=sha(source),artifactRestored=sha(packet/'.build'/path.replace('.ts','.js')))
 green,output,restored_seconds=replay(name+'-restored',main)
 row.update(restoredExit=green.returncode,restoredSeconds=restored_seconds,valid=row.get('detected',False) and green.returncode==0 and sha(source)==before)
 rows=[r for r in rows if r['name']!=name]+[row]
 (packet/'evidence/plants.json').write_text(json.dumps(rows,indent=2)+'\n')
 print(json.dumps(row),flush=True)
 if not row['valid']: raise SystemExit(1)
