import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../../vitest.config.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

const source = '82fbcf5f';

const fixture = (name: string) => /\.(test|steps)\.[jt]sx?$/.test(name);

const paths = execFileSync('git', ['ls-tree', '-r', '--name-only', source, '--', 'web/src', 'shared', 'server'], { cwd: root, encoding: 'utf8' })
  .trim().split('\n').filter(name => /\.(tsx?|json)$/.test(name) && !fixture(name));

const packed = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: paths.map(name => `${source}:${name}\n`).join(''), maxBuffer: 64 * 1024 * 1024 });

const modules = new Map<string, string>();

const loaded = new Map<string, string>();

let offset = 0;

for (const name of paths) {
  const newline = packed.indexOf(10, offset);
  const header = packed.subarray(offset, newline).toString();
  const match = /^[a-f0-9]+ blob (\d+)$/.exec(header);

  if (!match) throw new Error(`Pinned source could not be read: ${name}`);
  const size = Number(match[1]); offset = newline + 1;
  modules.set(name, packed.subarray(offset, offset + size).toString()); offset += size + 1;
}

process.once('exit', () => {
  const folder = path.join(root, 'artifacts/foldkit-board-tests-3'); fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `pinned-loads-${process.pid}.json`), JSON.stringify({ source, modules: Object.fromEntries(loaded) }, null, 2));
});

// Product modules come from the immutable Git object. Test fixtures remain live.
export default mergeConfig(base, defineConfig({ root, plugins: [{
  name: 'board-acceptance-committed-source', enforce: 'pre',
  resolveId(specifier, importer) {
    if (!importer || !specifier.startsWith('.')) return null;
    const filename = path.resolve(path.dirname(importer.split('?')[0]), specifier);
    const candidates = [filename, `${filename}.ts`, `${filename}.tsx`, `${filename}.json`, filename.replace(/\.js$/, '.ts')];

    for (const candidate of candidates) if (modules.has(path.relative(root, candidate))) return candidate;

    return null;
  },
  load(id) {
    const filename = id.split('?')[0]; const relative = path.relative(root, filename);

    if ((!relative.startsWith('web/src/') && !relative.startsWith('shared/') && !relative.startsWith('server/')) || fixture(relative) || !/\.(tsx?|json)$/.test(relative)) return null;
    const code = modules.get(relative);

    if (code === undefined) throw new Error(`Product module is outside pinned commit ${source}: ${relative}`);
    loaded.set(relative, createHash('sha256').update(code).digest('hex'));

    return code;
  },
}] }));
