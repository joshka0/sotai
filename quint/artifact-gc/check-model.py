#!/usr/bin/env python3
"""Run finite TLC checks, sequentially, with at most two workers."""
import hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
packet=root/'quint/artifact-gc'
out=Path(os.environ.get('ARTIFACT_OUT',str(Path(tempfile.gettempdir())/'artifact-quint-evidence')))
out.mkdir(parents=True,exist_ok=True)
quint=root/'quint/state-machines/node_modules/.bin/quint'
ALL='safe,collected,history,noRefusedCommit,gcSound'
cases=[]
for name,main in [('small','Small'),('scale','Scale'),('writer','Writer'),('copy','Copy'),('history','History'),('history-race','HistoryRace'),('rewrite','Rewrite'),('birth','Birth'),('orphan','Orphan'),('rollback','Rollback'),('deadlock','Deadlock')]:
 cases.extend([(name,main,ALL,None,0),(name+'-live',main,None,'live',0)])
cases += [('safety-witness','UnsafeWitness','safe',None,1),
 ('gc-witness','NoLock','collected',None,1),('history-witness','LostHistory','history',None,1),
 ('liveness-witness','NoGc',None,'live',1),('progress-witness','NoCommit',None,'live',1),
 ('fk-masked-gc-witness','FkMasksGc','gcSound,noRefusedCommit',None,1),
 ('gc-over-retention-witness','OverRetain','collected',None,1),
 ('writer-lock-witness','WriterNoLock','noRefusedCommit',None,1),
 ('writer-race-witness','Writer','noWriterRace',None,1),
 ('copy-race-witness','Copy','noCopyRace',None,1),
 ('history-race-witness','HistoryRace','noHistoryRace',None,1),
 ('deadlock-witness','Deadlock','noDeadlock',None,1),
 ('touch-replace','TouchReplace',ALL+',noDeadlock',None,0),('touch-replace-live','TouchReplace',None,'live',0),
 ('old-order-deadlock-witness','TouchReplaceOldOrder','noDeadlock',None,1)]
for main in ['LifecycleReplay','ConcurrentReplay','WriterReplay','CancelReplay','TouchReplaceReplay']:
 cases.append((main,main,'safe,collected',None,0))
for main in ['StorageRemovers','StorageWriter','StorageCopy']:
 cases.append((main,main,ALL,None,0))
if len(sys.argv)>1: cases=[c for c in cases if c[0] in sys.argv[1:]]
results=[]
for name,main,invariant,temporal,expected in cases:
 spec=packet/('StorageReplay.qnt' if main.startswith('Storage') else 'Replay.qnt' if 'Replay' in main else 'Lifecycle.qnt')
 command=[str(quint),'verify','--backend','tlc','--main',main,'--server-endpoint','localhost:18847',
  '--tlc-config',str(packet/'tlc.json'),str(spec)]
 if main.startswith('Storage'): command+=['--init','initStorage','--step','stepStorage']
 if invariant: command+=['--invariant',invariant]
 if temporal: command+=['--temporal',temporal]
 env=dict(os.environ,JAVA_TOOL_OPTIONS='-XX:ActiveProcessorCount=2')
 result=subprocess.run(command,cwd=out,capture_output=True,text=True,env=env)
 output=result.stdout+result.stderr
 (out/(name+'.log')).write_text(output)
 valid=result.returncode==expected and ('found a counterexample' in output if expected else '[ok] No violation found' in output)
 counts=re.search(r"(\d+) states generated, (\d+) distinct states found",output)
 row=dict(name=name,exit=result.returncode,expected=expected,valid=valid,command=command,
  specSha=hashlib.sha256(spec.read_bytes()).hexdigest(),
  distinctStates=int(counts.group(2)) if counts else None)
 results.append(row); print(json.dumps(row),flush=True)
 if not valid: break
(packet/'evidence/models.json').write_text(json.dumps(results,indent=2)+'\n')
sys.exit(0 if len(results)==len(cases) and all(r['valid'] for r in results) else 1)
