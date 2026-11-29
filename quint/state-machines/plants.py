#!/usr/bin/env python3
"""Plant native bugs, replay Quint traces through the real pure step and actor shell, then restore bytes on every path."""
from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
evidence = root / 'docs/state-machines/evidence'
# EF01_OUT moves the logs when another run holds the default folder.
out = Path(os.environ.get('EF01_OUT', '/private/tmp/claude-501/ef01-actor-out'))
out.mkdir(parents=True, exist_ok=True)
ack = 'web/src/app/collabAck.pure.ts'
step = 'web/src/app/offline/flushActor.pure.ts'
shell = 'web/src/app/offline/flushActor.ts'
closing = 'web/src/app/offline/closingCopy.ts'
# (name, file, old text, new text, how many times the old text occurs)
plants = [
    ('deletions-ignored', ack, 'const deletes = next.deletes.filter(checkpoint => !deletionsCovered(checkpoint.deletions, next.remoteDeletes));', 'const deletes = [];', 1),
    ('clock-ignored', ack, 'phase: inserts.length === 0 && deletes.length === 0 && vectorCovered(next.mine, next.remote)', 'phase: deletes.length === 0', 1),
    ('second-delete-forgotten', ack, 'len: end - previous.clock', 'len: previous.len', 1),
    ('owed-ignored', step, "return { ...state, owed: true, ack: transitionAck(state.ack, { type: 'local'", "return { ...state, ack: transitionAck(state.ack, { type: 'local'", 1),
    ('clear-unconfirmed', step, "state.connected && state.ack.phase === 'confirmed' && state.copy === 'present'", "state.connected && state.copy === 'present'", 1),
    ('clear-unsettled', step, 'state.settled && state.connected', 'state.connected', 1),
    ('frame-generation-unchecked', step, 'state.connected && message.generation === state.generation', 'state.connected', 2),
    ('write-done-forgets-dirty', step, "copy: 'present', dirty: true }", "copy: 'present' }", 1),
    ('clean-before-queued-edit', step, "message.type === 'idle' && state.copy === 'absent'", "state.copy === 'absent'", 1),
    ('clear-keeps-copy', step, "{ ...state, busy: 'none', copy: 'absent' }", "{ ...state, busy: 'none' }", 1),
    # The session-close wiring applies a local edit to the disk itself, not through the actor.
    ('bypass-actor-on-close', closing, "running.send({ type: 'local', ...localEdit(update) });", 'void storage.write();', 1),
    # Overflow and `close` (the EF01_overflow instance and its witness).
    ('overflow-forgotten', shell, 'else dropped.overflow = true;', 'else dropped.overflow = false;', 1),
    ('dropped-close-forgotten', shell, "if (message.type === 'close') dropped.close = true;", "if (message.type === 'close') dropped.close = false;", 1),
    ('dropped-close-overtakes', shell, 'if (dropped.close && (yield* Queue.size(mailbox)) === 0)', 'if (dropped.close)', 1),
    ('overflow-keeps-clearing', step, "case 'overflow': return { ...state, gaveUp: true, owed: true };", "case 'overflow': return { ...state, owed: true };", 1),
    ('overflow-writes-nothing', step, "case 'overflow': return { ...state, gaveUp: true, owed: true };", "case 'overflow': return { ...state, gaveUp: true };", 1),
    ('bypass-mailbox', shell, '    send(message) {\n', "    send(message) {\n      if (message.type === 'local') { Effect.runFork(handle(message)); return; }\n", 1),
]
if len(sys.argv) > 1:
    plants = [plant for plant in plants if plant[0] in sys.argv[1:]]
files = sorted({plant[1] for plant in plants})
originals = {name: (root / name).read_bytes() for name in files}
tsx = str(root / 'node_modules/.bin/tsx')

def replay(env):
    result = subprocess.run([tsx, 'quint/state-machines/replay.mjs'], cwd=root, capture_output=True, text=True, env={**os.environ, **env})
    return result.returncode, result.stdout + result.stderr

# Random traces first; the scripted witness is the control for a bug that random traces rarely reach.
runs = [('storage-random', {'FINCH_MAIN': 'EF01_storage', 'FINCH_TRACES': '100'}),
        ('safe-random', {'FINCH_MAIN': 'EF01_safe', 'FINCH_TRACES': '100'}),
        ('witness', {'FINCH_TRACE_TEST': '1'}),
        ('witness-late', {'FINCH_TRACE_TEST': 'late'}),
        ('witness-clean', {'FINCH_TRACE_TEST': 'clean'}),
        ('close-random', {'FINCH_MAIN': 'EF01_close', 'FINCH_TRACES': '100'}),
        ('witness-close', {'FINCH_TRACE_TEST': 'close'}),
        ('overflow-random', {'FINCH_MAIN': 'EF01_overflow', 'FINCH_TRACES': '100'}),
        ('witness-overflow', {'FINCH_TRACE_TEST': 'overflow'})]
results = []
try:
    for name, file, old, new, count in plants:
        path = root / file
        text = originals[file].decode()
        assert text.count(old) == count, name
        path.write_text(text.replace(old, new))
        row = {'plant': name, 'file': file, 'runs': {}, 'killedByStateMismatch': False}
        log = ''
        for label, env in runs:
            code, output = replay(env)
            log += f'--- {label} exit {code}\n{output}\n'
            row['runs'][label] = code
            if code != 0 and 'StateMismatchError' in output:
                row['killedByStateMismatch'] = True
                break
        (out / f'EF01-plant-{name}.log').write_text(log)
        results.append(row)
        print(json.dumps(row), flush=True)
        path.write_bytes(originals[file])
        if not row['killedByStateMismatch']:
            raise SystemExit(f'plant survived or harness failed: {name}')
finally:
    for file, data in originals.items():
        (root / file).write_bytes(data)
        assert hashlib.sha256((root / file).read_bytes()).digest() == hashlib.sha256(data).digest()
    if len(sys.argv) == 1:
        (evidence / 'EF01-plants.json').write_text(json.dumps(results, indent=2) + '\n')
for label, env in runs:
    code, output = replay(env)
    (out / f'EF01-replay-restored-{label}.log').write_text(output)
    print(json.dumps({'restored': label, 'exit': code}), flush=True)
    if code:
        raise SystemExit(code)
