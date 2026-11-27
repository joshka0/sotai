// S1 and H8 read the repository: locale bundles, sources, the manifest and the lockfile.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { z } from 'zod';
import { ROOT } from './stack.ts';
import { note, save } from '../theme/evidence.ts';

/** The commit the onboarding work starts from: the failure list with the operator's answers. */
export const BASELINE = '7bdfd40';

const REMOVED_KEYS = ['onboarding.features', 'onboarding.ai', 'onboarding.progress', 'onboarding.start.git', 'onboarding.start.gitAction'];

function flatten(value: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();

  if (value && typeof value === 'object' && !Array.isArray(value)) for (const [k, v] of Object.entries(value)) for (const [kk, vv] of flatten(v, prefix ? `${prefix}.${k}` : k)) out.set(kk, vv);
  else out.set(prefix, String(value));

  return out;
}

function files(dir: string, test: (file: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name), test) : test(path.join(dir, e.name)) ? [path.join(dir, e.name)] : []);
}

export function localeFiles() {
  return [...files(path.join(ROOT, 'web/src'), f => /\/i18n\/(?:brand\/)?[^/]+\.json$/.test(f)), ...files(path.join(ROOT, 'server/i18n'), f => f.endsWith('.json'))];
}

export function removedText(folder: string) {
  const found: string[] = [];

  for (const file of localeFiles()) {
    const keys = flatten(JSON.parse(fs.readFileSync(file, 'utf8'))); const rel = path.relative(ROOT, file);

    for (const [key, value] of keys) {
      if (REMOVED_KEYS.some(removed => key === removed || key.startsWith(`${removed}.`))) found.push(`${rel}: removed wizard key ${key}`);

      if (/Everything lives in Git/i.test(value)) found.push(`${rel}: "Everything lives in Git" at ${key}`);
    }
  }

  save(folder, 'S1-removed.json', found);
  assert.deepEqual(found, [], `${found.length} removed wizard keys or strings remain`);
}

export function usedKeys(folder: string) {
  const dir = path.join(ROOT, 'web/src/app/i18n');
  // The brand bundle (product-name strings) merges into the same `app` namespace.
  const read = (file: string) => fs.existsSync(file) ? flatten(JSON.parse(fs.readFileSync(file, 'utf8'))) : new Map<string, string>();
  const bundles = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ({ lang: f.replace('.json', ''), keys: new Map([...read(path.join(dir, f)), ...read(path.join(dir, 'brand', f))]) }));
  const en = bundles.find(b => b.lang === 'en'); assert.ok(en, 'English app bundle');
  const has = (keys: Map<string, string>, key: string) => keys.has(key) || [...keys.keys()].some(k => k.startsWith(`${key}_`));
  const missing: string[] = [];

  for (const bundle of bundles) for (const key of en.keys.keys()) if (key.startsWith('onboarding.') && !bundle.keys.has(key)) missing.push(`${bundle.lang}: missing ${key}`);

  for (const file of files(path.join(ROOT, 'web/src/app'), f => /\.tsx?$/.test(f) && !/\.test\./.test(f))) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/\bt\(\s*['"](onboarding\.[\w.]+)['"]/g)) if (!has(en.keys, m[1])) missing.push(`${path.relative(ROOT, file)}: ${m[1]} not in en`);
  }

  save(folder, 'S1-missing.json', missing);
  note(`app bundles: ${bundles.map(b => b.lang).join(', ')}`);
  assert.deepEqual(missing, [], `${missing.length} onboarding keys are missing from a locale`);
}

const lockSchema = z.object({ packages: z.record(z.string(), z.object({ version: z.string().optional(), license: z.string().optional() }).passthrough()) });

export function tourLibrary(folder: string) {
  const manifest = z.object({ dependencies: z.record(z.string(), z.string()).default({}), devDependencies: z.record(z.string(), z.string()).default({}) }).parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')));
  const declared = manifest.dependencies['driver.js'] ?? manifest.devDependencies['driver.js'];
  const lock = lockSchema.parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')));
  const before = lockSchema.parse(JSON.parse(execFileSync('git', ['show', `${BASELINE}:package-lock.json`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })));
  const added = Object.entries(lock.packages).filter(([name, p]) => name && (!before.packages[name] || before.packages[name].version !== p.version)).map(([name, p]) => ({ name, version: p.version, license: p.license ?? 'UNKNOWN' }));
  const copyleft = added.filter(p => /(?<!L)\bA?GPL/i.test(p.license));
  const installed = lock.packages['node_modules/driver.js'];
  save(folder, 'H8-dependencies.json', { declared: declared ?? null, installed: installed ?? null, added });
  assert.equal(declared, undefined, 'package.json must not declare driver.js (removed by ADR 0050)');
  assert.equal(installed, undefined, 'lockfile must not include driver.js (removed by ADR 0050)');
  assert.deepEqual(copyleft, [], 'a new dependency is under AGPL or GPL');
}
