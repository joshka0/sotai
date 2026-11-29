#!/usr/bin/env python3
"""Copy a completed run's receipts and generated traces into the proof packet."""
from pathlib import Path
import argparse,hashlib,json,shutil
p=argparse.ArgumentParser()
p.add_argument('--logs',type=Path,action='append',required=True)
p.add_argument('--source-revision',required=True)
p.add_argument('--model-revision',required=True)
a=p.parse_args()
root=Path(__file__).resolve().parents[2]
packet=root/'quint/artifact-gc'
out=packet/'evidence'
out.mkdir(exist_ok=True)
models=json.loads((out/'models.json').read_text())
if len(models)!=45 or not all(r['valid'] for r in models): raise SystemExit('Model matrix is incomplete or invalid')
for row in models:
 if row['expected']:
  paths=[d/(row['name']+'.log') for d in reversed(a.logs)]
  src=next((x for x in paths if x.exists()),None)
  if src is None: raise SystemExit('Missing witness '+row['name'])
  shutil.copyfile(src,out/(row['name']+'.log'))
plants=json.loads((out/'plants.json').read_text())
if len(plants)!=6 or not all(r['valid'] for r in plants): raise SystemExit('Plant matrix is incomplete or invalid')
for row in plants:
 paths=[d/(row['name']+'-red.log') for d in reversed(a.logs)]
 src=next((x for x in paths if x.exists()),None)
 if src is None: raise SystemExit('Missing plant log '+row['name'])
 shutil.copyfile(src,out/(row['name']+'-red.log'))
native={}
for directory in a.logs:
 for log in sorted(directory.glob('*.log')):
  for line in log.read_text().splitlines():
   if not line.startswith('{'): continue
   try: row=json.loads(line)
   except json.JSONDecodeError: continue
   if 'main' in row and row.get('tracesReplayed')==1: native[row['main']]=row
required={'LifecycleReplay','ConcurrentReplay','WriterReplay','CancelReplay','TouchReplaceReplay','StorageRemovers','StorageWriter','StorageCopy'}
if not required.issubset(native): raise SystemExit('Missing native traces '+str(required-set(native)))
traces=out/'traces'
traces.mkdir(exist_ok=True)
for main,row in native.items():
 trace_dir=Path(row['traceDir'])
 files=sorted(trace_dir.glob('*.itf.json'))
 if not files: raise SystemExit('Missing ITF trace for '+main)
 for i,trace in enumerate(files):
  shutil.copyfile(trace,traces/(main+'-'+str(i)+'.itf.json'))
 row['traceDir']='traces/'
(out/'native.json').write_text(json.dumps(native,indent=2)+'\n')
paths=['db/migrations/078_html_artifacts.sql','db/migrations/079_page_version_ownership.sql',
 'server/htmlArtifactStore.ts','server/trash/restoreRows.ts','server/content/pageContent.ts','server/content/copiedContent.ts',
 'server/content/binaryPages.ts','server/trash/service.ts','server/trash/storeRows.ts','server/authorization/store.ts','server/db/pool.ts']
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
binding=[]
for source in paths:
 artifact=source.removesuffix('.ts')+'.js' if source.endswith('.ts') else source
 binding.append(dict(source=source,sourceSha=sha(root/source),artifact=artifact,artifactSha=sha(packet/'.build'/artifact)))
receipt=dict(sourceRevision=a.source_revision,modelRevision=a.model_revision,binding=binding,
 modelInputs={name:sha(packet/name) for name in ['Lifecycle.qnt','Replay.qnt','StorageReplay.qnt']})
(out/'binding.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(dict(modelChecks=len(models),plants=len(plants),native=sorted(native))))
