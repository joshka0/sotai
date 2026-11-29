#!/usr/bin/env python3
"""Own a disposable PostgreSQL container; remove it even when a check fails."""
import os,subprocess,time,uuid
from pathlib import Path
root=Path(__file__).resolve().parents[2]
name='artifact-quint-'+uuid.uuid4().hex[:10]
started=False
try:
 subprocess.run(['docker','run','-d','--name',name,'-e','POSTGRES_USER=prover','-e','POSTGRES_PASSWORD=prover',
  '-e','POSTGRES_DB=prover','-p','127.0.0.1::5432','postgres:17-alpine'],check=True)
 started=True
 port=subprocess.check_output(['docker','port',name,'5432/tcp'],text=True).strip().rsplit(':',1)[1]
 # The image's init server uses only a socket. Probe SQL over TCP after its final restart.
 deadline=time.monotonic()+60
 while True:
  if subprocess.run(['docker','exec',name,'psql','-h','127.0.0.1','-U','prover','-d','prover',
   '-Atqc','SELECT 1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0: break
  if time.monotonic()>=deadline: raise RuntimeError('PostgreSQL TCP SQL readiness deadline exceeded')
  time.sleep(0.25)
 env=dict(os.environ,DATABASE_URL=f'postgres://prover:prover@127.0.0.1:{port}/prover')
 result=subprocess.run(['sh','quint/artifact-gc/run.sh'],cwd=root,env=env)
 raise SystemExit(result.returncode)
finally:
 if started: subprocess.run(['docker','rm','-f','-v',name],check=True)
