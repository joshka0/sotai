#!/usr/bin/env python3
"""Challenge the real socket-evidence guard, then restore its exact bytes."""
from pathlib import Path
import subprocess
import json

root = Path(__file__).resolve().parents[2]
source = root / 'web/src/app/collabAck.ts'
evidence = root / 'docs/state-machines/evidence'
command = [str(root / 'node_modules/.bin/vitest'), 'run', 'web/src/app/collabAck.test.ts', '-t', 'another tab broadcast']
original = source.read_bytes()
results = []
def run(name):
    result = subprocess.run(command, cwd=root, capture_output=True, text=True)
    output = result.stdout + result.stderr
    (evidence / f'EF01-shell-{name}.log').write_text(output)
    results.append({'check': name, 'exit': result.returncode})
    return result.returncode, output
try:
    baseline, _ = run('baseline')
    if baseline:
        raise SystemExit('shell baseline failed')
    old = 'emitSynced && internals.wsconnected'
    text = original.decode()
    assert text.count(old) == 1
    source.write_text(text.replace(old, 'internals.wsconnected'))
    code, output = run('plant')
    if code == 0 or 'AssertionError' not in output or 'expected true to be false' not in output:
        raise SystemExit('shell plant survived or failed outside the assertion')
finally:
    source.write_bytes(original)
    assert source.read_bytes() == original
    (evidence / 'EF01-shell-plants.json').write_text(json.dumps(results, indent=2) + '\n')
code, _ = run('restored')
(evidence / 'EF01-shell-plants.json').write_text(json.dumps(results, indent=2) + '\n')
raise SystemExit(code)
