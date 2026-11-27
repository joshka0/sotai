import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export class Stack {
  project = `sotai-ingest-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  password = randomBytes(32).toString('hex');
  commands = [];
  constructor(folder, image, port) {
    this.folder = folder; this.image = image; this.port = port;
    this.base = `http://127.0.0.1:${port}`;
  }
  env() {
    return { PATH: process.env.PATH, HOME: process.env.HOME, DOCKER_HOST: process.env.DOCKER_HOST,
      INGEST_PASSWORD: this.password, INGEST_IMAGE: this.image, INGEST_ORIGIN: this.base, INGEST_PORT: String(this.port) };
  }
  redact(value) { return String(value).replaceAll(this.password, '[fixture credential]'); }
  async command(name, bin, args, timeout = 120_000, extraEnv = {}) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const begin = Date.now(); let timedOut = false; const chunks = [];
      const child = spawn(bin, args, { cwd: ROOT, env: { ...this.env(), ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
      const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);

      for (const stream of [child.stdout, child.stderr]) stream.on('data', b => chunks.push(b));
      const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); }).finally(() => clearTimeout(timer));
      const output = this.redact(Buffer.concat(chunks).toString());
      fs.writeFileSync(path.join(this.folder, `${name}-${attempt}.txt`), output);
      this.commands.push({ name, attempt, code, timedOut, elapsedMs: Date.now() - begin,
        uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });

      if (timedOut && attempt === 1) continue;
      assert.equal(code, 0, `${name}: exit ${code}, timedOut=${timedOut}; see ${name}-${attempt}.txt`);

      return output;
    }
  }
  compose(args) { return ['compose', '-p', this.project, '-f', path.join(import.meta.dirname, 'compose.yaml'), ...args]; }
  docker(args) { return execFileSync('docker', args, { cwd: ROOT, env: this.env(), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }); }
  async open(build) {
    const probe = net.createServer();
    await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(this.port, '127.0.0.1', () => probe.close(resolve)); });

    if (build) await this.command('build', 'docker', ['build', '--label', 'sotai.gate=content-ingest', '--label', `sotai.source=${execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()}`, '-t', this.image, '.'], 15 * 60_000);
    this.imageSource = this.docker(['image', 'inspect', this.image, '--format', '{{ index .Config.Labels "sotai.source" }}']).trim();
    assert.match(this.imageSource, /^[a-f0-9]{40}$/, 'image has no valid sotai.source label');

    if (!build) assert.equal(execFileSync('git', ['diff', '--name-only', this.imageSource, '--', 'server', 'shared', 'db', 'web', 'Dockerfile', 'package-lock.json'], { cwd: ROOT, encoding: 'utf8' }).trim(), '', 'prebuilt image source differs from the product under test');
    this.started = true;
    await this.command('up', 'docker', this.compose(['up', '-d', '--wait', '--wait-timeout', '120']), 180_000);
    await this.ready();
    this.imageId = this.docker(['image', 'inspect', this.image, '--format', '{{.Id}}']).trim();
  }
  async ready() {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const until = Date.now() + 90_000;

      while (Date.now() < until) {
        try { if ((await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1500) })).ok) return; } catch { /* startup */ }

        await delay(300);
      }

      this.commands.push({ name: 'ready', attempt, timedOut: true, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
    }

    throw new Error('built app did not become healthy twice; inspect app log');
  }
  sql(query) { return this.docker(this.compose(['exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'ingest', '-v', 'ON_ERROR_STOP=1', '-At', '-c', query])).trim(); }
  files() { return this.docker(this.compose(['exec', '-T', 'app', 'find', '/app/data', '-type', 'f'])).trim().split('\n').filter(Boolean).sort(); }
  memory() { return this.docker(this.compose(['exec', '-T', 'app', 'cat', '/sys/fs/cgroup/memory.events', '/sys/fs/cgroup/memory.peak'])).trim(); }
  async restart() { await this.command('restart', 'docker', this.compose(['restart', 'app'])); await this.ready(); }
  async crash() { await this.command('crash', 'docker', this.compose(['kill', '-s', 'SIGKILL', 'app'])); await this.command('start', 'docker', this.compose(['start', 'app'])); await this.ready(); }
  async close() {
    if (!this.started) return;

    try {
      fs.writeFileSync(path.join(this.folder, 'app.log'), this.redact(this.docker(this.compose(['logs', '--no-color', 'app']))));
    } finally {
      await this.command('down', 'docker', this.compose(['down', '--volumes', '--remove-orphans']), 90_000);
    }

    const resources = {};

    for (const kind of ['container', 'volume', 'network']) {
      resources[kind] = this.docker([kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '-q']).trim();
      assert.equal(resources[kind], '', `owned ${kind} remains`);
    }

    fs.writeFileSync(path.join(this.folder, 'cleanup.json'), JSON.stringify({ project: this.project, resources }, null, 2));
  }
}
