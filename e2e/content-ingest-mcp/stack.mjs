import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { save } from './protocol.mjs';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export class Stack {
  password = randomBytes(32).toString('hex');
  commands = [];
  started = false;
  redactions = new Set();
  constructor(folder, image, backend, port) {
    this.folder = folder;
    this.image = image;
    this.backend = backend;
    this.port = port;
    this.project = `ingest-mcp-${process.pid}-${backend}`;
    this.base = `http://127.0.0.1:${port}`;
    this.base2 = `http://127.0.0.1:${port + 1}`;
  }
  env() {
    return {
      ...process.env,
      INGEST_MCP_PASSWORD: this.password,
      INGEST_MCP_IMAGE: this.image,
      INGEST_MCP_BACKEND: this.backend,
      INGEST_MCP_ORIGIN: this.base,
      INGEST_MCP_PORT: String(this.port),
      INGEST_MCP_PORT2: String(this.port + 1),
    };
  }
  clean(s) {
    let v = String(s).replaceAll(this.password, '[fixture credential]');

    for (const secret of this.redactions) v = v.replaceAll(secret, '[redacted]');

    return v
      .replace(/("dataBase64"\s*:\s*")[^"]*/g, '$1[redacted bytes]')
      .replace(/sotai_(?:pat|oat|ort)_[A-Za-z0-9_-]+/g, '[redacted bearer]')
      .replace(/(?:[A-Za-z0-9+/]{256,}={0,2})/g, '[redacted long encoding]');
  }
  compose(args) {
    return ['compose', '-p', this.project, '-f', path.join(import.meta.dirname, 'compose.yaml'), ...args];
  }
  docker(args, input) {
    return execFileSync('docker', args, {
      env: this.env(),
      input,
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }
  async command(label, args, timeout = 120000) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const start = Date.now();
      const chunks = [];
      let timedOut = false;
      const child = spawn('docker', args, { env: this.env(), cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });

      for (const s of [child.stdout, child.stderr]) s.on('data', (b) => chunks.push(b));

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeout);

      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', resolve);
      }).finally(() => clearTimeout(timer));

      this.commands.push({ label, attempt, code, timedOut, elapsedMs: Date.now() - start, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
      fs.writeFileSync(path.join(this.folder, `${label}-${attempt}.txt`), this.clean(Buffer.concat(chunks).toString()));

      if (timedOut && attempt === 1) continue;
      assert.equal(code, 0, `${label}: exit ${code}; timedOut=${timedOut}`);

      return;
    }
  }
  async ready(base = this.base) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const end = Date.now() + 90000;

      while (Date.now() < end) {
        try {
          if (this.sql('SELECT 1') === '1' && (await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) return;
        } catch {}

        await delay(200);
      }

      this.commands.push({ label: 'database-and-health', attempt, timedOut: true, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
    }

    assert.fail('container health timed out twice');
  }
  async readyStore() {
    const script = `const {S3Client,GetObjectCommand}=await import('@aws-sdk/client-s3');
      const client=new S3Client({endpoint:process.env.S3_ENDPOINT,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:process.env.S3_ACCESS_KEY,secretAccessKey:process.env.S3_SECRET_KEY}});
      try{const r=await client.send(new GetObjectCommand({Bucket:'ingest-mcp',Key:'fixture-store-control'}),{abortSignal:AbortSignal.timeout(1000)});if(await r.Body.transformToString()!=='invented store fixture')process.exitCode=2;}finally{client.destroy();}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const end = Date.now() + 45000;

      while (Date.now() < end) {
        try {
          this.appNode(script);
          this.commands.push({ label: 'object-store-ready', attempt, code: 0, control: 'pre-existing fixture-store-control' });

          return;
        } catch {}

        await delay(200);
      }

      this.commands.push({ label: 'object-store-ready', attempt, timedOut: true, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
    }

    assert.fail('object store readiness timed out twice');
  }
  async open(build = false) {
    for (const port of [this.port, this.port + 1]) {
      const server = net.createServer();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => server.close(resolve));
      });
    }

    if (build) await this.command('build', ['build', '--label', `sotai.source=${this.source}`, '-t', this.image, '.'], 900000);
    this.imageId = this.docker(['image', 'inspect', this.image, '--format', '{{.Id}}']).trim();
    this.imageSource = this.docker(['image', 'inspect', this.image, '--format', '{{index .Config.Labels "sotai.source"}}']).trim();
    assert.equal(this.imageSource, this.source, 'built image source label differs from requested baseline');
    this.started = true;
    await this.command('up', this.compose(['up', '-d', '--wait', '--wait-timeout', '120']), 180000);
    await this.ready();
    await this.command('replica-up', this.compose(['--profile', 'replica', 'up', '-d', 'app2']));
    await this.ready(this.base2);
  }
  sql(query) {
    return this.docker(this.compose(['exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'ingest_mcp', '-XAt', '-v', 'ON_ERROR_STOP=1']), query).trim();
  }
  rows(query) {
    const text = this.sql(`SELECT coalesce(json_agg(q),'[]'::json)::text FROM (${query}) q;`);

    return JSON.parse(text);
  }
  async restart(service = 'app', kill = false) {
    if (kill) {
      await this.command(`kill-${service}`, this.compose(['kill', '-s', 'SIGKILL', service]));
      await this.command(`start-${service}`, this.compose(['start', service]));
    } else await this.command(`restart-${service}`, this.compose(['restart', service]));
    await this.ready(service === 'app2' ? this.base2 : this.base);
  }
  async demo(on) {
    await this.command('demo', this.compose(['exec', '-T', 'app', 'sh', '-c', 'true']));
    this.demoMode = on;
    // Compose override changes the existing environment; no product test flag.
    const file = path.join(this.folder, 'demo.json');
    save(this.folder, 'demo.json', { services: { app: { environment: { SOTAI_DEMO_MODE: on ? '1' : '0' } } } });
    await this.command('demo-recreate', [...this.compose([]), '-f', file, 'up', '-d', '--no-deps', 'app']);
    await this.ready();
  }
  appNode(script, args = []) {
    return this.docker(this.compose(['exec', '-T', 'app', 'node', '--import', 'tsx', '--input-type=module', '-e', script, ...args]));
  }
  async close() {
    if (!this.started) return;
    fs.writeFileSync(path.join(this.folder, 'app.txt'), this.clean(this.docker(this.compose(['logs', '--no-color', 'app', 'app2']))));
    await this.command('down', this.compose(['--profile', 'replica', 'down', '--volumes', '--remove-orphans']), 90000);
    const remaining = {};

    for (const kind of ['container', 'volume', 'network']) {
      remaining[kind] = this.docker([
        kind,
        'ls',
        ...(kind === 'container' ? ['-a'] : []),
        '--filter',
        `label=com.docker.compose.project=${this.project}`,
        '-q',
      ]).trim();
      assert.equal(remaining[kind], '', `owned ${kind} remains`);
    }

    save(this.folder, 'cleanup.json', { project: this.project, remaining });
    this.started = false;
  }
}
