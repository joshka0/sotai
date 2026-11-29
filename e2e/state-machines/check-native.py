#!/usr/bin/env python3
"""Run the spike's native checks serially and preserve every exit code."""
from pathlib import Path
import subprocess
import json
import hashlib

root = Path(__file__).resolve().parents[2]
evidence = root / 'docs/state-machines/evidence'
commands = [
    ('plants-final', ['python3', 'quint/state-machines/plants.py']),
    ('shell-plants-final', ['python3', 'quint/state-machines/shell-plants.py']),
    ('tests-final', ['node_modules/.bin/vitest', 'run', 'web/src/app/collabAck.test.ts', 'web/src/app/offline/syncEngine.flush.test.ts', 'web/src/app/offline/syncEngine.retirement.acceptance.test.ts', 'web/src/app/offline/syncEngine.test.ts', 'web/src/app/offline/retirement.acceptance.test.ts', 'web/src/app/collabOffline.test.ts']),
    ('typecheck-final', ['npm', 'run', 'typecheck']),
    ('browser-final', ['node_modules/.bin/tsx', 'e2e/state-machines/ef01.mjs']),
    ('writable-final', ['node_modules/.bin/tsx', 'e2e/state-machines/ef01.mjs', '--writable']),
    ('build-final', ['npm', 'run', 'build']),
]
source = root / 'web/src/app/collabAck.pure.ts'
before = hashlib.sha256(source.read_bytes()).hexdigest()
rows = []
for name, command in commands:
    result = subprocess.run(command, cwd=root, capture_output=True, text=True)
    (evidence / f'EF01-{name}.log').write_text(result.stdout + result.stderr)
    row = {'check': name, 'command': command, 'exit': result.returncode}
    rows.append(row)
    (evidence / 'EF01-native.json').write_text(json.dumps(rows, indent=2) + '\n')
    print(json.dumps(row), flush=True)
    if result.returncode:
        raise SystemExit(result.returncode)
assert hashlib.sha256(source.read_bytes()).hexdigest() == before
paths = ['web/src/app/collabAck.pure.ts', 'web/src/app/collabAck.ts', 'web/src/app/offline/flushActor.pure.ts', 'web/src/app/offline/flushActor.ts', 'web/src/app/offline/syncEngine.ts', 'quint/state-machines/EF01.qnt', 'quint/state-machines/EF01_instances.qnt', 'tsconfig.state-machines-pure.json']
(evidence / 'EF01-source-binding.json').write_text(json.dumps({p: hashlib.sha256((root / p).read_bytes()).hexdigest() for p in paths}, indent=2) + '\n')
