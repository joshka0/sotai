import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { serverEnvironment } from './api.js';

const root = path.resolve(import.meta.dirname, '../..');
const folder = path.join(root, 'e2e/auth');
const artifacts = path.join(folder, 'artifacts');
const data = path.join(root, 'data');
const project = `sotai-auth-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
// One disposable password feeds Compose and the server. No credential-bearing
// URI is stored in source, and a caller cannot select a different database.
const databaseURL = new URL('postgresql://127.0.0.1:5480/auth_gate');
databaseURL.username = 'gate';
databaseURL.password = randomBytes(24).toString('base64url');
process.env.AUTH_GATE_DATABASE_PASSWORD = databaseURL.password;
const compose = ['compose', '-p', project, '-f', path.join(folder, 'compose.yaml')];
let server: ChildProcess | undefined;
let vitest: ChildProcess | undefined;
let controller: http.Server | undefined;
let ownData = false;
let composeStarted = false;
let shuttingDown = false;
let infrastructureError = '';
let log: fs.WriteStream | undefined;
const resetHistory: { reset: number; pid: number | undefined; options: object }[] = [];
const started = new Date().toISOString();
const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const hashes = Object.fromEntries(['FAILURE-LIST.md', 'api.ts', 'client.ts', 'fixtures.ts', 'accounts.test.ts', 'sso.test.ts', 'tokens.test.ts', 'oauth.test.ts', 'sockets.test.ts', 'mock-oidc.mjs', 'compose.yaml', 'run.ts', 'vitest.config.ts'].map(name =>
  [name, createHash('sha256').update(fs.readFileSync(path.join(folder, name))).digest('hex')]));

// Keep request evidence, but strip URL queries and invite secrets before writing.
function redact(value: string) {
  return value.replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replace(/("hostname":\s*")[^"]+/g, '$1gate-host')
    .replaceAll(root, '<repository>')
    .replace(/("url":\s*"[^"?]*)\?[^"\n]*/g, '$1?[redacted]')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|id_token|client_secret|password|cookie|authorization)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}
function capture(child: ChildProcess) {
  for (const stream of [child.stdout, child.stderr]) {
    let pending = '';
    stream?.setEncoding('utf8');
    stream?.on('data', chunk => {
      pending += chunk;
      const lines = pending.split('\n'); pending = lines.pop()!;
      for (const line of lines) log?.write(redact(line) + '\n');
    });
    stream?.on('end', () => { if (pending) log?.write(redact(pending) + '\n'); });
  }
}
async function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return true;
  return Promise.race([once(child, 'exit').then(() => true), delay(ms).then(() => false)]);
}
async function stopServer() {
  if (!server) return;
  const child = server; server = undefined;
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');
    if (!await exited(child, 5000)) { child.kill('SIGKILL'); await exited(child, 3000); }
  }
  assert.ok(child.exitCode !== null || child.signalCode !== null, 'recorded server PID did not exit');
}
async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is occupied; its owner was not stopped`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}
async function restart(options: { keepDatabase?: boolean; bootstrap?: boolean; https?: boolean; shortSession?: boolean }) {
  await stopServer();
  if (!options.keepDatabase) {
    // The DSN is never accepted from the caller. These operations can reach only
    // the PostgreSQL and Redis containers in THIS newly created compose project.
    execFileSync('docker', [...compose, 'exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'auth_gate', '-v', 'ON_ERROR_STOP=1', '-c', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'], { stdio: 'ignore' });
    execFileSync('docker', [...compose, 'exec', '-T', 'redis', 'redis-cli', 'FLUSHDB'], { stdio: 'ignore' });
    if (ownData) fs.rmSync(data, { recursive: true, force: true });
  }
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'development', ...serverEnvironment(options.bootstrap ?? true, options.https, options.shortSession),
    DATABASE_URL: databaseURL.href,
    REDIS_URL: 'redis://127.0.0.1:6380',
    FOLIO_SECRET: 'auth-gate-local-fixture-only-32-bytes-minimum',
    // Telemetry and external integrations are absent from this allowlisted environment.
    SENTRY_DSN: '', SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '',
  };
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server = child; capture(child);
  resetHistory.push({ reset: resetHistory.length + 1, pid: child.pid, options });
  log?.write(`RESET ${resetHistory.length} pid=${child.pid} options=${JSON.stringify(options)}\n`);
  let ready = false;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see artifacts/server.txt`);
    try {
      const r = await fetch('http://127.0.0.1:4880/api/health', { signal: AbortSignal.timeout(500) });
      if (r.ok) { ready = true; break; }
    } catch { /* The recorded child has not opened its listener yet. */ }
    await delay(150);
  }
  assert.ok(ready, 'server readiness timed out; see artifacts/server.txt');
}
async function cleanup() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (vitest && vitest.exitCode === null && vitest.signalCode === null) {
    vitest.kill('SIGTERM'); await exited(vitest, 5000);
  }
  await stopServer();
  if (controller) await new Promise<void>(resolve => controller!.close(() => resolve()));
  if (composeStarted) execFileSync('docker', [...compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 30_000 });
  if (ownData) fs.rmSync(data, { recursive: true, force: true });
  if (log) await new Promise<void>(resolve => log!.end(resolve));
}
function report(exitCode: number) {
  const resultFile = path.join(artifacts, 'results.json');
  const raw = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : {};
  const cases: any[] = (raw.testResults ?? []).flatMap((file: any) => file.assertionResults ?? []);
  const lines = [
    '# Sign-in acceptance gate', '', `Run: ${started}`, '',
    `Source under test: \`${source}\`. The gate files have the SHA-256 hashes in \`artifacts/run.json\`.`, '',
    'Command: `e2e/auth/run.sh`', '', `Exit code: ${exitCode}. Cases: ${cases.length}. Passed: ${cases.filter(c => c.status === 'passed').length}. Failed: ${cases.filter(c => c.status !== 'passed').length}.`, '',
    'Server log: [artifacts/server.txt](artifacts/server.txt). Result data: [artifacts/results.json](artifacts/results.json).', '',
    'The log strips URL queries and invitation secrets. All identities and keys are local fixtures.', '',
    infrastructureError ? `Infrastructure failure: ${redact(infrastructureError)}` : 'The suite ran against the repository server with PostgreSQL 17, Redis 7, and the containerized OIDC issuer.', '',
    '| Item | Cases | Pass | Fail | Result and first failure |', '|---|---:|---:|---:|---|',
  ];
  for (let item = 1; item <= 33; item++) {
    const own = cases.filter(c => Number(c.fullName.match(/\[(\d+)\]/)?.[1]) === item);
    const failed = own.filter(c => c.status !== 'passed');
    const reason = failed.length ? String(failed[0].failureMessages?.[0] ?? 'case did not finish').split('\n').slice(0, 3).join(' ').replace(/\|/g, '\\|').slice(0, 220) : own.length ? 'PASS' : `FAIL: runner did not execute cases (${infrastructureError || 'see runner result'})`;
    lines.push(`| ${item} | ${own.length} | ${own.length - failed.length} | ${failed.length || (own.length ? 0 : 1)} | ${redact(reason)} |`);
  }
  lines.push('', '## Coverage limits', '',
    '- A case that fails in fixture setup has no behavioral result for its later assertions. It is failed, never skipped.',
    '- Items blocked by bootstrap sign-up are weakly covered in this baseline. They need a rerun after the adapter and implementation align.',
    '- The suite uses HTTP and real WebSockets. It does not prove browser rendering, browser cookie enforcement, or a built-container runtime.',
    '- Item 9 samples three protected route families plus users and PATs; it cannot prove every future route.',
    '- Item 17 checks public account state and the original password. It cannot inspect private provider-link rows.',
    '- Item 22 covers token create/list/revoke, profile change and user administration; it does not enumerate every admin route.',
    '- Item 23 rejects a concrete privilege union. It does not mandate one precedence rule for every pair of valid credentials.',
    '- Item 7 proves the active limit blocks a correct password. It does not wait for the limit to expire.',
    '- Item 25 uses dynamic client registration, which the contract permits instead of CIMD.',
    '- Items 7, 10, 31 and 32 use bounded rate-limit, expiry and socket-close timing assumptions documented in README.md.',
    '- No case depends on Better Auth table names. Account absence is observed through the administrator user API.', '',
    '## Per-case results', '', '| Item | Case | Result | Reason |', '|---|---|---|---|');
  for (const c of cases) {
    const reason = c.status === 'passed' ? '' : String(c.failureMessages?.[0] ?? 'did not finish').split('\n')[0].replace(/\|/g, '\\|');
    lines.push(`| ${c.fullName.match(/\[(\d+)\]/)?.[1] ?? '?'} | ${c.title.replace(/\|/g, '\\|')} | ${c.status === 'passed' ? 'PASS' : 'FAIL'} | ${redact(reason)} |`);
  }
  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(artifacts, 'run.json'), JSON.stringify({ started, source, project, hashes, exitCode, infrastructureError, resetHistory, cleanedUp: !server && !controller?.listening }, null, 2) + '\n');
}
let code = 1;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
  infrastructureError = `runner interrupted by ${signal}`;
  void cleanup().finally(() => { report(130); process.exit(130); });
});
try {
  // Refuse existing local state; never infer ownership from an ignored pathname.
  assert.ok(!fs.existsSync(data), 'data/ already exists; use a clean dedicated gate worktree');
  assert.ok(!fs.existsSync(path.join(root, '.env')), '.env exists; gate refuses to read local credentials');
  for (const port of [4880, 4881, 5480, 6380, 8088]) await freePort(port);
  ownData = true;
  fs.mkdirSync(artifacts, { recursive: true });
  // Only the named outputs from this runner are replaced on a subsequent run.
  fs.rmSync(path.join(artifacts, 'results.json'), { force: true });
  log = fs.createWriteStream(path.join(artifacts, 'server.txt'));
  composeStarted = true;
  execFileSync('docker', [...compose, 'up', '-d', '--wait', '--wait-timeout', '60'], { stdio: 'inherit', timeout: 90_000 });
  controller = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/reset') { res.writeHead(404); return res.end(); }
    try {
      let body = ''; for await (const chunk of req) body += chunk;
      const options = JSON.parse(body || '{}');
      await restart(options);
      res.writeHead(200); res.end('ready');
    } catch (error) { res.writeHead(500); res.end(redact(String(error))); }
  });
  await new Promise<void>(resolve => controller!.listen(4881, '127.0.0.1', resolve));
  vitest = spawn(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'e2e/auth/vitest.config.ts'], { cwd: root, stdio: 'inherit' });
  const [result] = await once(vitest, 'exit'); code = typeof result === 'number' ? result : 1;
} catch (error) { infrastructureError = redact(String(error)); console.error(infrastructureError); }
finally {
  try { await cleanup(); } catch (error) { infrastructureError += ` cleanup: ${redact(String(error))}`; code = 1; }
  fs.mkdirSync(artifacts, { recursive: true }); report(code);
}
process.exitCode = code;
