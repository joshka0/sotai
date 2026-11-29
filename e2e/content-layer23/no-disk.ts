import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import JSZip from 'jszip';
import { z } from 'zod';
import * as h from '../content-store/harness.ts';
import { DATA, ROOT } from '../content-store/stack.ts';
import * as a from './api.ts';
import * as r from './runtime.ts';
import { test } from './cases.ts';

export function diskFiles(dir = DATA): string[] {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);

    if (file === path.join(DATA, 'assets')) return [];

    return entry.isDirectory() ? diskFiles(file) : [file];
  });
}

test('N3', 'production imports and paths have no removed storage modules', async () => {
  const available = new Set(execFileSync('rg', ['--files', 'server', 'db', 'shared'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n'));
  const files: string[] = [];
  const queue = ['server/index.ts', 'db/migrate.ts'];
  const seen = new Set<string>();
  const imports = (source: string) => [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)].map((match) => match[1]);

  while (queue.length) {
    const file = queue.shift()!;

    if (seen.has(file)) continue;
    seen.add(file);
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');

    if (file.startsWith('server/') || file.startsWith('db/')) files.push(file);

    for (const specifier of imports(source)) {
      if (!specifier.startsWith('.')) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier)).replace(/\.[cm]?js$/, '');
      const resolved = [target, `${target}.ts`, `${target}.tsx`, `${target}/index.ts`].find((candidate) => available.has(candidate));

      if (resolved) queue.push(resolved);
    }
  }

  const forbidden =
    /(?:^|\/)(?:mirror|scan|scanIgnore|git|gitInit|gitTree|gitProviders|gitCredentials|userGitCredentials|gitProcess|gitMerge|gitSync|lightFootprint|obsidianVault|canvasView|canvasToBoard)(?:\.[cm]?[jt]s)?$/;

  const found: string[] = [];

  for (const file of files) {
    const source = fs
      .readFileSync(path.join(ROOT, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

    if (/['"]canvas['"]|(?:\/canvas\/|\/canvas[A-Z])/.test(source)) found.push(`${file}: canvas kind handling`);

    for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g))
      if (forbidden.test(match[1])) found.push(`${file}: ${match[1]}`);

    if (/data[\\/]repos|(?:join|resolve)\(\s*[^\n]*['"]data['"]\s*,\s*['"]repos['"]/.test(source)) found.push(`${file}: data/repos path`);
  }

  h.note(`Production files checked=${files.length}; removed imports and paths=${JSON.stringify(found)}`);
  assert.deepEqual(found, []);
});

test('N4', 'removed Git, vault and light-footprint surfaces return 404 and space creation rejects their fields', async () => {
  const fixture = await h.fixture();
  const space = fixture.spaceId;
  const observations: { request: string; status: number }[] = [];
  let credentialId = '00000000-0000-4000-8000-000000000001';

  for (const [route, method, body] of [
    ['/api/git/branches', 'POST', {}],
    ['/api/git/repos?host=example.invalid', 'GET', undefined],
    ['/api/git/tree', 'GET', undefined],
    ['/api/me/git-credentials', 'GET', undefined],
    ['/api/me/git-credentials', 'POST', { host: 'example.invalid', provider: 'gitlab', token: 'synthetic-fixture-token', label: 'Fixture' }],
    ['/api/me/git-credentials/:id', 'DELETE', undefined],
    [`/api/spaces/${space}/git`, 'GET', undefined],
    [`/api/spaces/${space}/scan-settings`, 'PATCH', { lightFootprint: true, scanIgnore: ['.obsidian/'] }],
    [`/api/pages/${fixture.id}/canvas`, 'GET', undefined],
    [`/api/pages/${fixture.id}/canvas/convert`, 'GET', undefined],
    [`/api/pages/${fixture.id}/canvas/convert`, 'POST', {}],
  ] satisfies [string, string, unknown][]) {
    const request = route.replace(':id', credentialId);
    const response = await h.c.http(request, method, body, { cookie: h.manager.cookie });
    observations.push({ request: `${method} ${request}`, status: response.status });

    if (route === '/api/me/git-credentials' && method === 'POST' && response.status === 201)
      credentialId = z.object({ id: z.string().uuid() }).parse(response.body).id;
  }

  observations.forEach((row) => h.note(`${row.request}: ${row.status}`));
  const creates: number[] = [];

  for (const fields of [{ lightFootprint: true }, { rootPath: '.obsidian' }]) {
    const response = await h.c.http('/api/spaces', 'POST', { name: h.stamp('removed-space-mode'), ...fields }, { cookie: h.manager.cookie });
    h.note(`create ${JSON.stringify(fields)}: ${response.status}`);
    creates.push(response.status);
  }

  assert.deepEqual(
    observations.filter((row) => row.status !== 404),
    [],
    'removed baseline routes still answer',
  );
  assert.ok(
    creates.every((status) => status >= 400 && status < 500),
    'a removed space mode was accepted',
  );
});

test('T2', 'subtree move and rename have one transaction and no mixed path snapshot', async () => {
  const root = await h.fixture();
  const ids = [root.id];
  let parent = root.id;

  for (let depth = 0; depth < 3; depth++) {
    const f = await h.fixture('doc', parent);
    ids.push(f.id);
    parent = f.id;
  }

  const destination = await h.c.folder(h.manager.cookie, root.spaceId, 'Destination');

  async function rows() {
    return z
      .array(z.object({ id: z.string(), path: z.string(), tx: z.string(), content_tx: z.string(), rev: z.coerce.number() }))
      .parse(
        (
          await h.sql(
            `SELECT n.id,n.path,n.xmin::text AS tx,c.xmin::text AS content_tx,c.rev FROM ${h.schema.nodes} n JOIN ${h.schema.content} c ON c.page_id=n.id WHERE n.id=ANY($1) ORDER BY n.id`,
            [ids],
          )
        ).rows,
      );
  }

  for (const [action, body] of [
    ['move', { toParentPath: (await h.node(destination)).path }],
    ['slug', { slug: h.stamp('atomic-parent') }],
  ] satisfies [string, object][]) {
    const before = await rows();
    assert.equal(before.length, ids.length);
    const operation = h.c.http(`/api/pages/${root.id}/${action}`, 'POST', body, { cookie: h.manager.cookie });
    let done = false;
    void operation.finally(() => {
      done = true;
    });
    const samples: Awaited<ReturnType<typeof rows>>[] = [];

    while (!done) samples.push(await rows());
    h.c.ok(await operation, 'atomic subtree operation');
    const after = await rows();
    samples.push(after);
    assert.equal(new Set(after.flatMap((row) => [row.tx, row.content_tx])).size, 1, 'subtree nodes and bodies used more than one transaction');

    for (const row of after) {
      const old = before.find((old) => old.id === row.id);
      assert.ok(old);
      assert.equal(row.rev, old.rev + 1);
      assert.notEqual(row.path, old.path);
    }

    for (const sample of samples) {
      const paths = sample.map((row) => row.path);
      assert.ok(
        JSON.stringify(paths) === JSON.stringify(before.map((row) => row.path)) || JSON.stringify(paths) === JSON.stringify(after.map((row) => row.path)),
        'reader saw a mix of old and new subtree paths',
      );
    }

    h.note(`${action}: ${samples.length} whole-subtree snapshots; one xmin for every node/content row`);
  }
});

test('T3', 'startup serves no HTTP while its migration table is locked', async () => {
  await h.stack.stop();
  const client = await h.pool.connect();
  let starting: Promise<void> | undefined;

  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE schema_migrations IN ACCESS EXCLUSIVE MODE');
    starting = h.stack.start();
    void starting.catch(() => {});
    await h.c.until(
      async () =>
        Number(
          (
            await h.sql(
              "SELECT count(*) AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query ILIKE '%schema_migrations%' ",
            )
          ).rows[0].n,
        ) > 0,
      10_000,
      'target startup reaches the blocked migration table',
    );
    let answered = false;

    try {
      await fetch(`${h.stack.base}/api/health`, { signal: AbortSignal.timeout(500) });
      answered = true;
    } catch {}

    assert.equal(answered, false, 'server listened while migrations were blocked');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await starting;
  }

  const applied = z
    .array(z.object({ name: z.string() }))
    .parse((await h.sql('SELECT name FROM schema_migrations ORDER BY name')).rows)
    .map((row) => row.name);

  assert.deepEqual(
    applied,
    fs
      .readdirSync(path.join(ROOT, 'db/migrations'))
      .filter((name) => name.endsWith('.sql'))
      .sort(),
  );
  h.note('Startup waited for a real Postgres migration-table lock; all migration files are recorded before health succeeds');
});

// Register these after the text cases in the runner, so the observer covers
// every production startup and write before its final absence assertions.
export function finalChecks() {
  test('N2', 'disk corruption cannot change body, tree, search, backlinks, tags or export', async () => {
    const f = await h.fixture();
    const target = await h.fixture('doc', f.spaceId);
    const token = h.stamp('sotai_search').replaceAll('-', '');
    await h.replace(f.id, `# Content\n\n${token} #layer23tag [Target](${(await h.node(target.id)).path})\n`);

    const routes = [
      `/api/pages/${f.id}`,
      `/api/spaces/${f.spaceId}/tree`,
      `/api/search?q=${token}`,
      `/api/pages/${target.id}/backlinks`,
      `/api/spaces/${f.spaceId}/tags`,
      `/api/pages/${f.id}/export.md`,
    ];

    async function capture() {
      const found: string[] = [];

      for (const route of routes) {
        const response = await a.raw(route, h.manager.cookie);
        assert.equal(response.status, 200, route);
        found.push(response.bytes.toString());
      }

      return found;
    }

    await h.c.until(async () => (await a.raw(routes[2], h.manager.cookie)).bytes.toString().includes(f.id), 5000, 'nonempty search control');
    const before = await capture();
    assert.ok(before[0].includes(token));
    assert.ok(before[3].includes(f.id), 'nonempty backlink control');
    assert.ok(before[4].includes('layer23tag'), 'nonempty tag control');
    assert.ok(before[5].includes(token));

    const saved = new Map(
      diskFiles()
        .filter((file) => fs.lstatSync(file).isFile())
        .map((file) => [file, fs.readFileSync(file)]),
    );

    try {
      for (const file of saved.keys()) fs.writeFileSync(file, 'GATE DISK POISON\n');
      assert.deepEqual(await capture(), before, 'a reader used disk state instead of stored API content');
    } finally {
      for (const [file, bytes] of saved) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bytes);
      }
    }

    h.note(`${saved.size} non-asset files poisoned; six nonempty API reader controls unchanged`);
  });
  test('N1', 'every supported text kind stays out of the disk tree throughout the gate', async () => {
    for (const kind of h.kinds) {
      const f = await h.fixture(kind);
      h.c.ok(await h.ownWrite(f.id, kind, h.stamp('no-disk')), 'write each text kind');
      await h.row(f.id);
    }

    const events = r.observations();
    assert.ok(
      events.some((row) => row.kind === 'ready'),
      'runtime observer did not load',
    );
    const disk = events.filter((row) => row.kind === 'disk');
    h.note(`data/repos operations=${disk.length}; sample=${JSON.stringify(disk.slice(0, 8))}; non-asset files=${diskFiles().length}`);
    assert.deepEqual(disk, [], 'production touched data/repos');
    assert.equal(fs.existsSync(path.join(DATA, 'repos')), false);
    assert.deepEqual(diskFiles(), [], 'a page left a file outside data/assets');
  });
  test('N5', 'the target starts no Git process during the whole content invocation', async () => {
    const events = r.observations();
    const commands = events.filter((row) => row.kind === 'git');
    h.note(`Target Git launches=${commands.length}; sample=${JSON.stringify(commands.slice(0, 8))}; positive observer control is retained`);
    assert.deepEqual(commands, []);

    const starts = fs.existsSync(r.gitTrace)
      ? fs
          .readFileSync(r.gitTrace, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line) => z.object({ event: z.string() }).passthrough().parse(JSON.parse(line)))
          .filter((row) => row.event === 'start')
      : [];

    assert.deepEqual(starts, [], 'inherited Git trace recorded a target Git process');
  });
}
