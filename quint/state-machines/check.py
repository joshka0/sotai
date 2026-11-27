#!/usr/bin/env python3
"""Check the EF01 flush-actor model. Expected RED cases must be counterexamples."""
from pathlib import Path
import json
import os
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
models = root / 'quint/state-machines'
evidence = root / 'docs/state-machines/evidence'
quint = models / 'node_modules/.bin/quint'
# TLC, Apalache and their logs stay outside the worktree.
# EF01_OUT and EF01_PORT move the output and the Apalache server port when another run holds the defaults.
out = Path(os.environ.get('EF01_OUT', '/private/tmp/claude-501/ef01-actor-out'))
out.mkdir(parents=True, exist_ok=True)
port = os.environ.get('EF01_PORT', '18841')
endpoint = f'localhost:{port}'
occupied = subprocess.run(['lsof', '-t', f'-iTCP:{port}', '-sTCP:LISTEN'], capture_output=True, text=True)
if occupied.returncode == 0:
    raise SystemExit(f'port {port} is occupied; its owner was not stopped')

def verify(main, invariant, extra=()):
    return [str(quint), 'verify', '--backend', 'tlc', '--main', main, *extra, '--server-endpoint', endpoint,
            '--tlc-config', str(models / 'tlc.json'), str(models / 'EF01_instances.qnt')] + (['--invariant', invariant] if invariant else [])

ALL = 'ackSound,copySafe,editKept'
checks = [
    ('typecheck', [str(quint), 'typecheck', str(models / 'EF01_instances.qnt')], 0),
    ('storage', verify('EF01_storage', ALL), 0),
    ('fixed-ack', verify('EF01_safe', ALL), 0),
    ('legacy-ack', verify('EF01_legacy', 'ackSound'), 1),
    ('peer-plant', verify('EF01_peer_plant', 'ackSound'), 1),
    ('bypass-plant', verify('EF01_bypass_plant', 'copySafe'), 1),
    ('bypass-plant-edit', verify('EF01_bypass_plant', 'editKept'), 1),
    ('drop-plant', verify('EF01_drop_plant', 'copySafe'), 1),
    ('drop-plant-edit', verify('EF01_drop_plant', 'editKept'), 1),
    ('close', verify('EF01_close', ALL), 0),
    ('close-bypass-plant', verify('EF01_close_bypass_plant', 'copySafe'), 1),
    ('close-bypass-plant-edit', verify('EF01_close_bypass_plant', 'editKept'), 1),
    ('close-drop-plant', verify('EF01_close_drop_plant', 'copySafe'), 1),
    ('close-drop-plant-edit', verify('EF01_close_drop_plant', 'editKept'), 1),
    ('overflow', verify('EF01_overflow', ALL), 0),
    ('overflow-plant', verify('EF01_overflow_plant', 'copySafe'), 1),
    ('overflow-plant-edit', verify('EF01_overflow_plant', 'editKept'), 1),
    ('liveness', verify('EF01_safe', None, ['--step', 'stepHealthy', '--temporal', 'happyLiveness']), 0),
    ('witness', [str(quint), 'test', '--main', 'EF01_runs', '--match', 'writableClears|editDuringClear', str(models / 'EF01_instances.qnt')], 0),
    ('close-witness', [str(quint), 'test', '--main', 'EF01_close_runs', '--match', 'closeClears|closeEditDuringClear', str(models / 'EF01_instances.qnt')], 0),
]
if len(sys.argv) > 1:
    checks = [c for c in checks if c[0] in sys.argv[1:]]
results = []
for name, command, expected in checks:
    result = subprocess.run(command, capture_output=True, text=True, cwd=out)
    output = result.stdout + result.stderr
    (out / f'EF01-{name}.log').write_text(output)
    counterexample = 'found a counterexample' in output
    valid = result.returncode == expected and ((counterexample if expected else '[ok] No violation found' in output) if 'verify' in command else True)
    row = {'check': name, 'exit': result.returncode, 'expected': expected, 'counterexample': counterexample, 'valid': valid}
    results.append(row)
    print(json.dumps(row), flush=True)
    if not valid:
        break
if len(sys.argv) == 1:
    (evidence / 'EF01-models.json').write_text(json.dumps(results, indent=2) + '\n')
raise SystemExit(0 if len(results) == len(checks) and all(r['valid'] for r in results) else 1)
