// Runs the planted faults of plants.mjs against the agent host browser gate, one at a time, on one running stack.
//
//   node e2e/malleable/run-plants.mjs            # preflight, stack, unplanted control, every plant, closing control
//   node e2e/malleable/run-plants.mjs --check    # preflight only: no stack, no browser, no file change
//   node e2e/malleable/run-plants.mjs --only A6a,A7b
//   node e2e/malleable/run-plants.mjs --screens  # J13 controls and plants only
//
// For each plant: check every `from` occurs exactly once, write the plant, wait until Vite serves the changed module,
// run only the matching test (`--grep '<item> '`, or the proof driver for A15), judge the failure, then restore the
// exact original bytes in `finally`. The restore refuses to write over a file that changed while the plant was in
// place; it reports the file and stops the run. A plant counts as caught only when its test fails and the failure's
// stack passes through the assertion the plant names. Any other failure is `failed-elsewhere`, read by hand.
//
// The stack mirrors run.mjs with its own database and Redis prefix, so it never meets a gate run.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { transformWithOxc } from 'vite';

const screens = process.argv.includes('--screens');

const { plants: allPlants } = await import(screens ? './screens-plants.mjs' : './plants.mjs');

const root = path.resolve(import.meta.dirname, '../..');

const gateName = screens ? 'screens.browser.ts' : 'malleable.browser.ts';

const gateFile = path.join(root, 'e2e/malleable', gateName);

const args = process.argv.slice(2);

const checkOnly = args.includes('--check');

const onlyAt = args.indexOf('--only');

const only = onlyAt >= 0 ? new Set(args[onlyAt + 1].split(',')) : null;

const plants = only ? allPlants.filter(plant => only.has(plant.id)) : allPlants;

const controlGrep = screens ? `(${plants.map(plant => plant.item).join('|')}) ` : undefined;

const sha = buffer => createHash('sha256').update(buffer).digest('hex');

const occurrences = (text, part) => { let count = 0;

 for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) count++;

 return count; };

// --- Preflight: fragments and expected assertion lines. ---
const gateLines = fs.readFileSync(gateFile, 'utf8').split('\n');

const testStart = name => gateLines.findIndex(line => line.startsWith(`test('${name}`));

function expectedLines(plant) {
  if (!plant.expect) return [];

  return plant.expect.map(({ test, text, nth = 1, helper }) => {
    const start = testStart(test);

    if (start < 0) throw new Error(`${plant.id}: no test '${test}' in the gate`);
    let end = gateLines.findIndex((line, at) => at > start && line.startsWith('test('));

    if (end < 0) end = gateLines.length;
    const hits = [];

    for (let at = start; at < end; at++) if (gateLines[at].includes(text)) hits.push(at + 1);

    if (hits.length < nth) throw new Error(`${plant.id}: assertion ${nth} of '${text}' not found in test '${test}'`);

    if (!helper) return [hits[nth - 1]];
    // The assertion calls a helper of the gate: Playwright then reports the helper's line and no frame of the test.
    const from = gateLines.findIndex(line => line.startsWith(`async function ${helper}(`));
    const to = gateLines.findIndex((line, at) => at > from && line.startsWith('}'));

    if (from < 0 || to < 0 || !gateLines[hits[nth - 1] - 1].includes(`${helper}(`)) throw new Error(`${plant.id}: '${text}' does not call helper ${helper}`);

    return [hits[nth - 1], ...Array.from({ length: to - from - 1 }, (_, at) => from + at + 2)];
  }).flat();
}

function plantText(plant, original) {
  let text = original;

  for (const [at, edit] of plant.edits.entries()) {
    const count = occurrences(text, edit.from);

    if (count !== 1) return { error: `edit ${at + 1}: original text found ${count} times in ${plant.file}, need exactly 1` };
    text = text.replace(edit.from, () => edit.to);
  }

  return { text };
}

const preflight = [];

for (const plant of plants) {
  try {
    const full = path.join(root, plant.file);
    const original = fs.readFileSync(full, 'utf8');
    const planted = plantText(plant, original);

    // Parse the replacement with the app's actual transformer before any product file or browser is touched.
    if (!planted.error) await transformWithOxc(planted.text, full);
    preflight.push({ id: plant.id, lines: expectedLines(plant), error: planted.error ?? null });
  } catch (error) { preflight.push({ id: plant.id, lines: [], error: String(error) }); }
}

for (const entry of preflight) process.stdout.write(`${entry.id.padEnd(5)} ${entry.error ? `REFUSED ${entry.error}` : `ok, expects line ${entry.lines.join(' or ') || 'proof'}`}\n`);

if (checkOnly) process.exit(preflight.some(entry => entry.error) ? 1 : 0);

// --- Stack (as run.mjs, other names). ---
const { default: pg } = await import('pg');

const { default: Redis } = await import('ioredis');

const evidence = path.resolve(process.env.MALLEABLE_EVIDENCE ?? '/share/effect-folio/malleable/gate-browser-plants');

fs.mkdirSync(evidence, { recursive: true });

const database = 'effect_sotai_malleable_plants';

const prefix = 'effect-folio:malleable-plants:';

const admin = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5432/postgres' });

const redis = new Redis('redis://127.0.0.1:6379');

const children = [];

const logs = [];

let created = false;

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => resolve(address.port)); });
});

const [api, web] = await Promise.all([freePort(), freePort()]);

const env = { ...process.env, MALLEABLE_API_PORT: String(api), MALLEABLE_WEB_PORT: String(web), MALLEABLE_EVIDENCE: evidence,
  MALLEABLE_RUN_ID: randomBytes(8).toString('hex'),
  DATABASE_URL: `postgres://postgres@127.0.0.1:5432/${database}`,
  REDIS_URL: `redis://127.0.0.1:6379/?keyPrefix=${encodeURIComponent(prefix)}`,
  PUBLIC_URL: `http://127.0.0.1:${web}`, PORT: String(api), ASSET_BACKEND: 'local',
  FOLIO_SECRET: randomBytes(32).toString('hex'), FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@acme.example', NODE_ENV: 'development',
};

function command(argv, label, executable = process.execPath) {
  const fd = fs.openSync(path.join(evidence, `${label}.log`), 'w'); logs.push(fd);
  const child = spawn(executable, argv, { cwd: root, env, stdio: ['ignore', fd, fd] }); children.push(child);
  child.on('error', error => fs.appendFileSync(path.join(evidence, `${label}.log`), String(error)));

  return child;
}

async function start(argv, label, url) {
  const child = command(argv, label);
  const until = Date.now() + 180_000;

  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}; see ${label}.log`);

    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch {}

    await delay(300);
  }

  throw new Error(`${label} did not become ready; see ${label}.log`);
}

async function run(argv, label, executable, limit = 300_000) {
  const child = command(argv, label, executable);
  const timer = setTimeout(() => child.kill('SIGKILL'), limit);
  const code = await new Promise(resolve => child.once('exit', code => resolve(code ?? 1)));
  clearTimeout(timer);

  return code;
}

// --- One gate run, judged. ---
const playwright = path.join(root, 'node_modules/.bin/playwright');

const stripAnsi = text => stripVTControlCharacters(String(text ?? ''));

function testsOf(report) {
  const out = [];

  const walk = suite => {
    for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) {
      const results = test.results ?? [];
      const last = results.at(-1);
      out.push({ title: spec.title, status: last?.status ?? 'skipped',
        errors: results.flatMap(result => (result.errors?.length ? result.errors : result.error ? [result.error] : []))
          .map(error => ({ message: stripAnsi(error.message), stack: stripAnsi(error.stack), line: error.location?.file?.endsWith(gateName) ? error.location.line : null })) });
    }

    for (const child of suite.suites ?? []) walk(child);
  };

  for (const suite of report.suites ?? []) walk(suite);

  return { tests: out, errors: (report.errors ?? []).map(error => stripAnsi(error.message)) };
}

async function gate(label, grep) {
  const dir = path.join(evidence, 'runs', label);
  fs.mkdirSync(dir, { recursive: true });
  const testFilter = grep ? ['--grep', grep] : [];

  const code = await run(['test', '--config', 'e2e/malleable/playwright.config.ts', ...testFilter], `runs/${label}/browser`, playwright);
  const json = path.join(evidence, 'browser.json');
  const report = fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, 'utf8')) : null;

  if (fs.existsSync(json)) fs.renameSync(json, path.join(dir, 'browser.json'));
  const artifacts = path.join(evidence, 'browser-artifacts');

  if (fs.existsSync(artifacts)) fs.renameSync(artifacts, path.join(dir, 'browser-artifacts'));

  const testReport = report ? testsOf(report) : { tests: [], errors: ['no browser.json'] };

  return { code, ...testReport };
}

async function proof(label, driver) {
  const dir = path.join(evidence, 'runs', label);
  fs.mkdirSync(dir, { recursive: true });
  const script = driver === 'surface' ? 'web/src/app/sidebar/page/proof/drive.mjs' : 'web/src/app/sidebar/page/proof/drive-history.mjs';
  const out = path.join(dir, driver);
  const code = await run([script, env.PUBLIC_URL, out], `runs/${label}/${driver}`);
  const file = path.join(out, driver === 'surface' ? 'proof-results.json' : 'history-results.json');

  return { code, result: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null };
}

function judgeBrowser(plant, lines, outcome) {
  const test = outcome.tests.find(entry => entry.title.startsWith(`${plant.item} `));

  if (!test) return { verdict: 'setup', why: `no result for ${plant.item}: ${outcome.errors.join(' | ') || `exit ${outcome.code}`}` };

  if (test.status === 'passed') return { verdict: 'missed', why: 'the test passed with the plant in place' };
  const marks = lines.map(line => `${gateName}:${line}:`);
  const hit = test.errors.find(error => lines.includes(error.line) || marks.some(mark => error.stack.includes(mark)));
  const first = test.errors[0];

  if (hit) return { verdict: 'caught', why: hit.message.split('\n').slice(0, 6).join(' ').slice(0, 400) };

  return { verdict: 'failed-elsewhere', why: `${test.status}${first?.line ? ` at line ${first.line}` : ''}: ${(first?.message ?? '').split('\n').slice(0, 6).join(' ').slice(0, 400)}` };
}

function judgeProof(plant, outcome) {
  const { result } = outcome;

  if (!result) return { verdict: 'setup', why: `${plant.proof.driver} driver wrote no result (exit ${outcome.code})` };

  if (plant.proof.refusal) {
    const entry = result.refusals?.find(item => item.label === plant.proof.refusal);

    if (!entry) return { verdict: 'setup', why: `no refusal '${plant.proof.refusal}' in the result` };

    return entry.ok ? { verdict: 'caught', why: `'${plant.proof.refusal}' was accepted; refused ${result.refusals.filter(item => !item.ok).length}/10` }
      : { verdict: 'missed', why: `'${plant.proof.refusal}' still refused (${entry.refusal?.code})` };
  }

  const check = result.checks?.find(item => item.name === plant.proof.check);

  if (!check) return { verdict: 'setup', why: `no check '${plant.proof.check}' in the result` };

  return check.ok ? { verdict: 'missed', why: `'${plant.proof.check}' still passes` }
    : { verdict: 'caught', why: `'${plant.proof.check}' failed: ${JSON.stringify(check.detail ?? null).slice(0, 300)}` };
}

// --- Planting. ---
const served = async file => {
  const response = await fetch(`${env.PUBLIC_URL}/${path.relative(path.join(root, 'web'), path.join(root, file))}`, { signal: AbortSignal.timeout(10_000) });

  return `${response.status}\n${await response.text()}`;
};

async function waitServed(file, accept) {
  const until = Date.now() + 30_000;

  while (Date.now() < until) { if (accept(await served(file))) return true; await delay(300); }

  return false;
}

let active = null;

let vite = null;

/** Writes a product file and tells Vite it changed. */
const write = (full, bytes) => { fs.writeFileSync(full, bytes); vite?.watcher.emit('change', full); };

let stopped = null;

function restore() {
  if (!active) return null;
  const { file, original, planted } = active;
  const full = path.join(root, file);
  const now = fs.readFileSync(full);

  if (!now.equals(planted)) {
    stopped = `${file} changed while plant ${active.id} was in place: not restored. Planted sha ${sha(planted)}, now ${sha(now)}, original sha ${sha(original)}.`;
    fs.writeFileSync(path.join(evidence, `conflict-${active.id}.orig`), original);
    active = null;

    return stopped;
  }

  write(full, original);

  if (!fs.readFileSync(full).equals(original)) stopped = `${file}: restore of ${active.id} did not verify`;
  active = null;

  return stopped;
}

// On a signal: restore first, stop the children; the database and Redis prefix stay and the next run refuses them.
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  const problem = restore();

  if (problem) process.stderr.write(`${problem}\n`);

  for (const child of children) if (child.exitCode === null) child.kill('SIGKILL');
  process.stderr.write(`Interrupted: drop database ${database} and keys ${prefix}* by hand.\n`);
  process.exit(130);
});

async function runPlant(plant, lines) {
  const full = path.join(root, plant.file);
  const original = fs.readFileSync(full);
  const planted = plantText(plant, original.toString('utf8'));

  if (planted.error) return { verdict: 'refused', why: planted.error };
  const baseline = await served(plant.file);

  try {
    active = { id: plant.id, file: plant.file, original, planted: Buffer.from(planted.text, 'utf8') };
    write(full, active.planted);

    if (!await waitServed(plant.file, body => body !== baseline)) {
      fs.writeFileSync(path.join(evidence, `unserved-${plant.id}.txt`), `baseline:\n${baseline}\n\nserved now:\n${await served(plant.file)}\n\ndisk:\n${fs.readFileSync(full, 'utf8')}`);

      return { verdict: 'setup', why: 'Vite did not serve the planted module within 30 s' };
    }

    if (plant.proof) return judgeProof(plant, await proof(plant.id, plant.proof.driver));

    return judgeBrowser(plant, lines, await gate(plant.id, `${plant.item} `));
  } finally {
    const problem = restore();

    if (!problem && !await waitServed(plant.file, body => body === baseline)) fs.appendFileSync(path.join(evidence, 'warnings.txt'), `${plant.id}: served module differs from its pre-plant body after restore\n`);
  }
}

const results = [];

let exit = 1;

try {
  if (preflight.every(entry => entry.error)) throw new Error('every plant was refused in preflight');
  await admin.connect();

  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) throw new Error(`Refuse existing database ${database}`);

  if ((await redis.keys(`${prefix}*`)).length) throw new Error(`Refuse existing Redis keys under ${prefix}`);
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  await start(['--import', 'tsx', 'server/index.ts'], 'server', `http://127.0.0.1:${api}/api/health`);
  // Vite runs in this process (the settings of serve.ts), so each write is announced to it directly: its file
  // watcher missed a second write to the same file here (A2b after A2a on log.pure.ts, 2026-11-15).
  Object.assign(process.env, env);
  const { createServer } = await import('vite');
  vite = await createServer({
    configFile: path.join(root, 'web/vite.config.ts'), logLevel: 'error',
    server: {
      host: '127.0.0.1', port: web, strictPort: true, hmr: false,
      proxy: Object.fromEntries(['/api', '/files', '/theme.css', '/theme-assets/', '/collab', '/events'].map(prefix => [prefix, { target: `http://127.0.0.1:${api}`, ws: true }])),
    },
  });
  await vite.listen();
  // Control: the unplanted tree must pass each item before a plant on it can count.
  const control = await gate('control-before', controlGrep);
  const green = new Set(control.tests.filter(test => test.status === 'passed').map(test => test.title.split(' ')[0]));
  const proofControl = screens ? null : { surface: await proof('control-before', 'surface'), history: await proof('control-before', 'history') };

  if (proofControl && proofControl.surface.result?.refusals?.filter(item => !item.ok).length === 10 && proofControl.history.result?.checks?.every(item => item.ok)) green.add('A15');

  for (const plant of plants) {
    const pre = preflight.find(entry => entry.id === plant.id);
    let judged;

    if (stopped) judged = { verdict: 'not-run', why: `run stopped: ${stopped}` };
    else if (pre.error) judged = { verdict: 'refused', why: pre.error };
    else if (!green.has(plant.item)) judged = { verdict: 'not-run', why: `${plant.item} is not green on the unplanted tree` };
    else judged = await runPlant(plant, pre.lines);
    results.push({ id: plant.id, item: plant.item, file: plant.file, does: plant.does, ...judged });
    process.stdout.write(`${plant.id.padEnd(5)} ${judged.verdict.padEnd(16)} ${judged.why}\n`);
    fs.writeFileSync(path.join(evidence, 'plants-result.json'), JSON.stringify({ results }, null, 2));
  }

  const after = stopped ? null : await gate('control-after', controlGrep);
  fs.writeFileSync(path.join(evidence, 'plants-result.json'), JSON.stringify({
    control: control.tests.map(test => ({ title: test.title, status: test.status })), proofControl: proofControl ? {
      surface: { code: proofControl.surface.code, refused: proofControl.surface.result?.refusals?.filter(item => !item.ok).length ?? null },
      history: { code: proofControl.history.code, passed: proofControl.history.result?.checks?.filter(item => item.ok).length ?? null },
    } : null,
    results, stopped, controlAfter: after?.tests.map(test => ({ title: test.title, status: test.status })) ?? null,
  }, null, 2));
  exit = stopped || (screens && (results.some(result => result.verdict !== 'caught')
    || !after || after.tests.some(test => test.status !== 'passed'))) ? 1 : 0;
} catch (error) {
  exit = 1;
  fs.writeFileSync(path.join(evidence, 'runner-error.txt'), String(error?.stack ?? error));
  process.stderr.write(`${error}\n`);
} finally {
  const problem = restore();

  if (problem) process.stderr.write(`${problem}\n`);

  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);

    if (child.exitCode === null) { child.kill('SIGKILL'); await new Promise(resolve => child.once('exit', resolve)); }
  }

  await vite?.close();

  for (const fd of logs) fs.closeSync(fd);

  if (created) {
    const keys = await redis.keys(`${prefix}*`);

 if (keys.length) await redis.del(...keys);
    await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [database]);
    await admin.query(`DROP DATABASE ${database}`);
    fs.writeFileSync(path.join(evidence, 'cleanup.json'), JSON.stringify({ databaseDropped: true, redisKeysRemoved: keys.length, redisKeysRemaining: (await redis.keys(`${prefix}*`)).length }));
  }

  await redis.quit(); await admin.end();

  if (stopped) process.stderr.write(`STOPPED: ${stopped}\n`);
}

process.exitCode = exit;
