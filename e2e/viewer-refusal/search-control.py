#!/usr/bin/env python3
"""Run the existing search suite on a React base archive and the current head."""
import argparse, hashlib, json, os, re, socket, subprocess, sys, urllib.parse, uuid
from pathlib import Path
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('baseline', type=Path, help='Git archive of the React baseline ref with the head node_modules linked')
parser.add_argument('--base-ref', default='HEAD', help='Git ref the baseline archive was exported from (default: HEAD)')
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
base = args.baseline.resolve()
folder = root / 'e2e/viewer-refusal'
runs = folder / 'runs'
runs.mkdir(exist_ok=True)
project = 'sotai-search-control-' + uuid.uuid4().hex[:8]
password = uuid.uuid4().hex
inherited = ('PATH', 'HOME', 'TMPDIR', 'TERM', 'LANG', 'LC_ALL', 'NODE_OPTIONS', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'AGENT_VAULT_TOKEN', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'CURL_CA_BUNDLE')
env = {key: os.environ[key] for key in inherited if key in os.environ}
env.update(VF_DATABASE_PASSWORD=password, VF_PG_PORT='5501', VF_REDIS_PORT='6401')
compose = ['docker', 'compose', '-p', project, '-f', str(folder / 'compose.yaml')]
revision = lambda ref: subprocess.check_output(['git', 'rev-parse', ref], cwd=root, text=True).strip()
result = {'base': revision(args.base_ref), 'head': revision('HEAD'), 'project': project, 'cases': {}}
started = False

def redact(value):
    value = re.sub(r'\x1b\[[0-9;]*m', '', value.replace(password, '[redacted]'))
    return re.sub(r'''((?:password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+''', r'\1[redacted]', value, flags=re.IGNORECASE)
def run(command, cwd=root, environment=env):
    proc = subprocess.Popen(command, cwd=cwd, env=environment, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for line in proc.stdout: print(redact(line), end='', flush=True)
    return proc.wait()
try:
    for tree in (base, root):
        for name in ('.env', 'data'):
            if (tree / name).exists(): raise RuntimeError(f'{tree.name}/{name} exists; use an unused test tree')
    for name in ('package-lock.json', 'server/search.test.ts'):
        if (base / name).read_bytes() != (root / name).read_bytes(): raise RuntimeError(f'base and head differ in {name}; this control requires identical dependencies and assertions')
        result[name] = hashlib.sha256((root / name).read_bytes()).hexdigest()
    for port in (5501, 6401):
        with socket.socket() as check: check.bind(('127.0.0.1', port))
    started = True
    if run(compose + ['up', '-d', '--wait', '--wait-timeout', '180']): raise RuntimeError('control services did not start')
    authority = f'gate:{urllib.parse.quote(password)}@127.0.0.1:5501'
    testenv = dict(env, NODE_ENV='test', DATABASE_URL=urllib.parse.urlunsplit(('postgres', authority, '/refusal_gate', '', '')), REDIS_URL='redis://127.0.0.1:6401')
    for label, tree in (('base', base), ('head', root)):
        command = ['npm', 'test', '--', 'server/search.test.ts', '--testTimeout=30000', '--hookTimeout=60000', '--reporter=default', '--reporter=json', f'--outputFile.json={runs / ("search-" + label + ".json")}']
        print(f'SEARCH CONTROL {label}: {result[label]}', flush=True)
        result['cases'][label] = run(command, tree, testenv)
except Exception as error:
    result['infrastructure'] = redact(str(error)); print(result['infrastructure'], flush=True)
finally:
    if started: result['cleanup'] = run(compose + ['down', '--volumes', '--remove-orphans'])
    (runs / 'search-control.json').write_text(json.dumps(result, indent=2) + '\n')
sys.exit(0 if result['cases'] == {'base': 0, 'head': 0} and result.get('cleanup') == 0 else 1)
