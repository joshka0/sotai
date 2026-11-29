import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../vitest.config.ts';

const root = path.resolve(import.meta.dirname, '../..');
const source = process.env.EXPECTED_PRINCIPAL_PRODUCT_REF;
if (!source || !/^[a-f0-9]{8,40}$/.test(source)) throw new Error('Set EXPECTED_PRINCIPAL_PRODUCT_REF to the committed candidate');
const mutant = process.env.EXPECTED_PRINCIPAL_TEST_MUTANT ?? '';
if (!['', 'skip-comparison', 'skip-retirement', 'allow-broadcast', 'omit-owner-key', 'load-foreign', 'keep-private', 'reopen-retired', 'skip-socket-admission'].includes(mutant)) throw new Error('Unknown acceptance mutant');
const fixture = (name: string) => /\.(test|steps)\.[jt]sx?$/.test(name);
const paths = execFileSync('git', ['ls-tree', '-r', '--name-only', source, '--', 'web/src', 'shared', 'server'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(name => /\.(tsx?|json)$/.test(name) && !fixture(name));
const packed = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: paths.map(name => `${source}:${name}\n`).join(''), maxBuffer: 64 * 1024 * 1024 });
const modules = new Map<string, string>(); const loaded = new Map<string, string>(); let offset = 0;
for (const name of paths) {
  const newline = packed.indexOf(10, offset); const header = packed.subarray(offset, newline).toString();
  const match = /^[a-f0-9]+ blob (\d+)$/.exec(header); if (!match) throw new Error(`Cannot read ${source}:${name}`);
  const size = Number(match[1]); offset = newline + 1; modules.set(name, packed.subarray(offset, offset + size).toString()); offset += size + 1;
}
let mutations = 0;
function replace(code: string, from: string, to: string) {
  if (code.split(from).length !== 2) throw new Error('The acceptance mutant needs source review'); mutations++; return code.replace(from, to);
}
process.once('exit', () => {
  const folder = path.join(root, 'artifacts/expected-principal-tests'); fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `pinned-loads-${process.pid}.json`), JSON.stringify({ source, mutant, mutations, modules: Object.fromEntries(loaded) }, null, 2));
});
export default mergeConfig(base, defineConfig({ root, plugins: [{
  name: 'expected-principal-committed-source', enforce: 'pre',
  resolveId(specifier, importer) {
    if (!importer || !specifier.startsWith('.')) return null;
    const name = path.resolve(path.dirname(importer.split('?')[0]), specifier);
    for (const candidate of [name, `${name}.ts`, `${name}.tsx`, `${name}.json`, name.replace(/\.js$/, '.ts')]) if (modules.has(path.relative(root, candidate))) return candidate;
    return null;
  },
  load(id) {
    const relative = path.relative(root, id.split('?')[0]);
    if (process.env.EXPECTED_PRINCIPAL_TRACE_IMPORTS === '1') fs.appendFileSync(path.join(root, 'artifacts/expected-principal-tests/import-trace.log'), relative + '\n');
    if (!/^(web\/src|shared|server)\//.test(relative) || fixture(relative) || !/\.(tsx?|json)$/.test(relative)) return null;
    let code = modules.get(relative); if (code === undefined) throw new Error(`Source path is outside ${source}: ${relative}`);
    if (mutant === 'skip-comparison' && relative === 'shared/expectedPrincipal.ts') code = replace(code, "return actual.kind !== 'anonymous' && actual.userId === userId ? undefined : 'mismatch';", 'return undefined;');
    if (mutant === 'skip-retirement' && relative === 'web/src/app/principalFetch.ts') code = replace(code, '      retirePrincipal();', '      void retirePrincipal;');
    if (mutant === 'allow-broadcast' && relative === 'web/src/app/PrincipalWebsocketProvider.ts') code = replace(code, 'disableBc: true,', 'disableBc: false,');
    if (mutant === 'omit-owner-key' && relative === 'web/src/app/offline/ownership.ts') code = replace(code, 'return JSON.stringify([isOwnerId(ownerId) ? ownerId : null, pageId]);', 'return JSON.stringify([pageId]);');
    if (mutant === 'load-foreign' && relative === 'web/src/app/offline/ownership.ts') code = replace(code, 'return isOwnerId(record.ownerId) && record.ownerId === documentUserId();', 'return isOwnerId(record.ownerId);');
    if (mutant === 'keep-private' && relative === 'web/src/app/auth/PrincipalBoundary.tsx') code = replace(code, '  if (!retired) return children;', '  if (true) return children;');
    if (mutant === 'reopen-retired' && relative === 'web/src/app/expectedPrincipal.ts') code = replace(code, "export function observePrincipal(userId: string | null): void {\n  if (principal.kind === 'retired') return;", "export function observePrincipal(userId: string | null): void {\n  if (principal.kind === 'retired') principal = { kind: 'anonymous' };");
    if (mutant === 'skip-socket-admission' && relative === 'server/auth/socketAdmission.ts') code = replace(code, 'if (identity) await withTransaction(async () => undefined);', 'void identity;');
    loaded.set(relative, createHash('sha256').update(code).digest('hex')); return code;
  },
}] }));
