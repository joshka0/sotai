// Admin Activity gate, build and source cases of FAILURE-LIST.md that no browser or database can show: the
// translation bundles (U06), the split between the two UI builds (U07), and the type check and build (U09).
// These read the checkout and run the repository's own commands; they start no server.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { ARTIFACTS, BASE_REF, ROOT } from './env.ts';

const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const gitOrEmpty = (...args: string[]) => {
  try {
    return git(...args);
  } catch {
    return '';
  }
};

const lines = (text: string) => text.split('\n').filter(Boolean);

/** Files of the checkout under `dir` that differ from the base commit: added, modified, and untracked. */
function changedFiles(dir: string) {
  const tracked = lines(git('diff', '--name-status', BASE_REF, '--', dir)).map((l) => {
    const [status, file] = l.split('\t');

    return { status: status![0]!, file: file! };
  });

  const untracked = lines(git('ls-files', '-o', '--exclude-standard', dir)).map((file) => ({ status: 'A', file }));

  return [...tracked, ...untracked].filter((c) => c.status !== 'D');
}

function flatten(value: unknown, prefix = '', out: Record<string, unknown> = {}) {
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix] = value;

  return out;
}

const readJson = (text: string) => {
  try {
    return flatten(JSON.parse(text));
  } catch {
    return {};
  }
};

test('[U06] the English bundle gains the Activity strings, and every other shipped language has each new key with text', async () => {
  const bundles = lines(git('ls-files', '-c', '-o', '--exclude-standard', 'web/src')).filter((f) => /(^|\/)i18n\/(.+\/)?en\.json$/.test(f));
  assert.ok(bundles.length > 0, 'fixture: English bundles exist');
  const newKeys: { dir: string; key: string; value: unknown }[] = [];

  for (const file of bundles) {
    const now = readJson(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    const was = readJson(gitOrEmpty('show', `${BASE_REF}:${file}`));

    for (const [key, value] of Object.entries(now)) if (!(key in was)) newKeys.push({ dir: path.dirname(file), key, value });
  }

  assert.ok(
    newKeys.length >= 8,
    `the English bundle gained ${newKeys.length} keys; an Activity page needs at least a title, six filters, paging, export and states (8+)`,
  );
  assert.ok(
    newKeys.some((k) => /activity/i.test(`${k.dir}.${k.key}`)),
    'no new key belongs to Activity',
  );

  const languages = fs
    .readdirSync(path.join(ROOT, 'web/src/app/i18n'))
    .filter((f) => /^[a-z]{2}\.json$/.test(f))
    .map((f) => f.slice(0, 2))
    .filter((l) => l !== 'en');

  assert.ok(languages.length >= 11, `fixture: ${languages.length} other languages ship`);
  const missing: string[] = [];

  for (const language of languages) {
    const cache = new Map<string, Record<string, unknown>>();

    for (const { dir, key } of newKeys) {
      if (!cache.has(dir))
        cache.set(
          dir,
          readJson(fs.existsSync(path.join(ROOT, dir, `${language}.json`)) ? fs.readFileSync(path.join(ROOT, dir, `${language}.json`), 'utf8') : '{}'),
        );
      const value = cache.get(dir)![key];

      if (typeof value !== 'string' || value.trim() === '') missing.push(`${language}:${dir}:${key}`);
    }
  }

  assert.deepEqual(missing, [], `new keys without text in a shipped language: ${missing.slice(0, 12).join(', ')}`);
  const company = newKeys.filter((k) => typeof k.value === 'string' && /praize/i.test(k.value));
  assert.deepEqual(company, [], 'a new English string names a company');
});

test("[U07] the Activity UI exists only in the build's own toolkit: Foldkit on main, React on the legacy React build", async () => {
  const foldkit = fs.existsSync(path.join(ROOT, 'web/src/app/fk/root'));
  const changed = changedFiles('web/src').filter((c) => !/\.test\.|i18n\//.test(c.file));
  const text = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
  const activityFiles = changed.filter((c) => /activity/i.test(c.file) || /admin\/activity/.test(text(c.file)));
  assert.ok(activityFiles.length > 0, 'no source file of this build mentions the Activity page');

  if (foldkit) {
    const react = changed.filter((c) => c.status === 'A' && c.file.endsWith('.tsx'));
    assert.deepEqual(react, [], 'the Foldkit build adds a React component');
    const island = path.join(ROOT, 'web/src/app/fk/root/islandRoute.tsx');

    if (fs.existsSync(island)) assert.ok(!/activity/i.test(fs.readFileSync(island, 'utf8')), 'the Foldkit build mounts Activity as a React island');
    assert.ok(
      activityFiles.some((c) => /\.ts$/.test(c.file) && c.file.includes('/fk/')),
      'the Foldkit build has no Activity view under web/src/app/fk',
    );
  } else {
    const foldkitUse = activityFiles.filter((c) => /from ['"](@foldkit\/ui|foldkit)['"]|\/fk\//.test(text(c.file)));
    assert.deepEqual(foldkitUse, [], 'the React build depends on a Foldkit Activity view');
    assert.ok(
      activityFiles.some((c) => c.file.endsWith('.tsx')),
      'the React build has no Activity component',
    );
  }
});

test('[U09] the type check and the production build pass', async () => {
  test.setTimeout(900_000);
  const type = spawnSync('npm', ['run', 'typecheck'], { cwd: ROOT, encoding: 'utf8', timeout: 600_000, env: { ...process.env, FORCE_COLOR: '0' } });
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  fs.writeFileSync(path.join(ARTIFACTS, 'typecheck.log'), `${type.stdout}\n${type.stderr}`);
  assert.equal(type.status, 0, `npm run typecheck exited ${type.status}: ${(type.stdout + type.stderr).slice(-1200)}`);
  // The runner builds once for the browser cases and passes the exit code; a direct run builds here.
  const given = process.env.ACTIVITY_GATE_BUILD_EXIT;

  if (given !== undefined) {
    assert.equal(given, '0', `npm run build exited ${given}; see artifacts/build.log`);

    return;
  }

  const build = spawnSync('npm', ['run', 'build'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 600_000,
    env: { ...process.env, SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' },
  });

  fs.writeFileSync(path.join(ARTIFACTS, 'build.log'), `${build.stdout}\n${build.stderr}`);
  assert.equal(build.status, 0, `npm run build exited ${build.status}`);
});
