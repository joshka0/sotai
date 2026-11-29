#!/usr/bin/env python3
"""Run the independent server cases against a built image. No assertions live here."""
import argparse, json, os, re, socket, subprocess, sys, time, urllib.parse, urllib.request, uuid
from pathlib import Path
root = Path(__file__).resolve().parents[2]
folder = root / 'e2e/viewer-refusal'
runs = folder / 'runs'
runs.mkdir(exist_ok=True)
parser = argparse.ArgumentParser(description='Run the independent server cases against a built Sotai image; uses ports 4898, 5498 and 6398.')
parser.add_argument('image', nargs='?', default='sotai:viewer-refusal-react', help='Docker image tag to test')
image = parser.parse_args().image
project = 'sotai-viewer-refusal-container-' + uuid.uuid4().hex[:8]
name = project + '-app'
password = uuid.uuid4().hex
def database_url(host, port):
    authority = f'gate:{urllib.parse.quote(password)}@{host}:{port}'
    return urllib.parse.urlunsplit(('postgres', authority, '/refusal_gate', '', ''))
ports = (4898, 5498, 6398)
for port in ports:
    with socket.socket() as check:
        check.bind(('127.0.0.1', port))
env = dict(os.environ, VF_DATABASE_PASSWORD=password, VF_PG_PORT=str(ports[1]), VF_REDIS_PORT=str(ports[2]))
compose = ['docker', 'compose', '-p', project, '-f', str(folder / 'compose.yaml')]
def redact(value):
    value = value.replace(password, '[redacted]')
    return re.sub(r'(/api/invite/)[^/\s"?]+', r'\1[redacted]', value)
def run(command, environment=env):
    result = subprocess.run(command, cwd=root, env=environment, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(redact(result.stdout), end='', flush=True)
    return result.returncode
result = {'image': image, 'head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip(), 'project': project}
try:
    if run(compose + ['up', '-d', '--wait', '--wait-timeout', '180']):
        raise RuntimeError('container backing services did not start')
    appenv = dict(env, NODE_ENV='production', PORT='4870', PUBLIC_URL='http://127.0.0.1:4898',
                  DATABASE_URL=database_url('postgres', 5432),
                  REDIS_URL='redis://redis:6379', FOLIO_BOOTSTRAP_ADMIN_EMAIL='bootstrap@example.com',
                  FOLIO_SECRET=uuid.uuid4().hex + uuid.uuid4().hex, SENTRY_DSN='', SENTRY_AUTH_TOKEN='', POSTHOG_API_KEY='')
    fields = ['NODE_ENV', 'PORT', 'PUBLIC_URL', 'DATABASE_URL', 'REDIS_URL', 'FOLIO_BOOTSTRAP_ADMIN_EMAIL', 'FOLIO_SECRET', 'SENTRY_DSN', 'SENTRY_AUTH_TOKEN', 'POSTHOG_API_KEY']
    args = ['docker', 'run', '-d', '--name', name, '--network', project + '_default', '-p', '127.0.0.1:4898:4870']
    for field in fields: args += ['--env', field]
    if run(args + [image], appenv): raise RuntimeError('app container did not start')
    ready = False
    for _ in range(480):
        try:
            with urllib.request.urlopen('http://127.0.0.1:4898/api/health', timeout=1) as response:
                if response.status == 200: ready = True; break
        except Exception: pass
        time.sleep(.5)
    if not ready: raise RuntimeError('app container health timed out')
    log = runs / 'container-server.log'
    log.write_text(redact(subprocess.check_output(['docker', 'logs', name], stderr=subprocess.STDOUT, text=True)))
    gateenv = dict(env, VF_SERVER_PORT='4898', VF_PG_PORT='5498', VF_REDIS_PORT='6398',
                   AUTHZ_LIVE_GATE_BASE='http://127.0.0.1:4898',
                   AUTHZ_LIVE_GATE_DATABASE_URL=database_url('127.0.0.1', 5498),
                   VF_SERVER_LOG=str(log))
    result['tests'] = run(['node', 'node_modules/vitest/vitest.mjs', 'run', '--config', 'e2e/viewer-refusal/vitest.config.ts', 'e2e/viewer-refusal/server-', '--outputFile.json=e2e/viewer-refusal/runs/container-server.json'], gateenv)
    result['imageId'] = subprocess.check_output(['docker', 'image', 'inspect', image, '--format', '{{.Id}}'], text=True).strip()
except Exception as error:
    result['infrastructure'] = redact(str(error))
    print(result['infrastructure'], flush=True)
finally:
    run(['docker', 'rm', '-f', name])
    result['cleanup'] = run(compose + ['down', '--volumes', '--remove-orphans'])
    (runs / 'container-result.json').write_text(json.dumps(result, indent=2) + '\n')
sys.exit(0 if result.get('tests') == 0 and result.get('cleanup') == 0 else 1)
