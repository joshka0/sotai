#!/usr/bin/env python3
"""Run the existing full unit suite with disposable PostgreSQL and Redis."""
import argparse, json, os, re, socket, subprocess, sys, urllib.parse, uuid
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--pg-port', type=int, default=5499)
parser.add_argument('--redis-port', type=int, default=6399)
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
folder = root / 'e2e/viewer-refusal'
runs = folder / 'runs'
runs.mkdir(exist_ok=True)
project = 'sotai-viewer-units-' + uuid.uuid4().hex[:8]
password = uuid.uuid4().hex
inherited = ('PATH', 'HOME', 'TMPDIR', 'TERM', 'LANG', 'LC_ALL', 'NODE_OPTIONS', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'AGENT_VAULT_TOKEN', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'CURL_CA_BUNDLE')
env = {key: os.environ[key] for key in inherited if key in os.environ}
env.update(VF_DATABASE_PASSWORD=password, VF_PG_PORT=str(args.pg_port), VF_REDIS_PORT=str(args.redis_port))
compose = ['docker', 'compose', '-p', project, '-f', str(folder / 'compose.yaml')]
command = ['npm', 'test', '--', '--testTimeout=30000', '--hookTimeout=60000', '--reporter=default', '--reporter=json', '--outputFile.json=e2e/viewer-refusal/runs/full-unit.json']
result = {'head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip(), 'project': project, 'command': command, 'ports': [args.pg_port, args.redis_port]}
started = False

def redact(value):
    value = value.replace(password, '[redacted]')
    value = re.sub(r'(/api/invite/)[^/\s"?]+', r'\1[redacted]', value)
    return re.sub(r'''((?:password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+''', r'\1[redacted]', value, flags=re.IGNORECASE)

def run(command, environment=env):
    proc = subprocess.Popen(command, cwd=root, env=environment, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for line in proc.stdout:
        print(redact(line), end='', flush=True)
    return proc.wait()

try:
    for name in ('.env', 'data'):
        if (root / name).exists(): raise RuntimeError(f'{name} exists; use an unused task worktree for this disposable run')
    for port in (args.pg_port, args.redis_port):
        with socket.socket() as check: check.bind(('127.0.0.1', port))
    started = True
    if run(compose + ['up', '-d', '--wait', '--wait-timeout', '180']):
        raise RuntimeError('unit backing services did not start')
    authority = f'gate:{urllib.parse.quote(password)}@127.0.0.1:{args.pg_port}'
    # Public fixture settings from the existing expected-principal acceptance runner.
    testenv = dict(env, NODE_ENV='test', FOLIO_SCIM_TOKEN='expected-principal-test-scim', ASSET_BACKEND='local', PUBLIC_URL='http://localhost:3000', DATABASE_URL=urllib.parse.urlunsplit(('postgres', authority, '/refusal_gate', '', '')), REDIS_URL=f'redis://127.0.0.1:{args.redis_port}')
    result['tests'] = run(command, testenv)
except Exception as error:
    result['infrastructure'] = redact(str(error))
    print(result['infrastructure'], flush=True)
finally:
    if started: result['cleanup'] = run(compose + ['down', '--volumes', '--remove-orphans'])
    (runs / 'full-unit-result.json').write_text(json.dumps(result, indent=2) + '\n')
sys.exit(0 if result.get('tests') == 0 and result.get('cleanup') == 0 else 1)
