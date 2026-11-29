// Run only in this task's idle worktree against a disposable database.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const writer = new URL('../../server/auth/emailProofs.ts', import.meta.url);
const fixed = readFileSync(writer, 'utf8');
const call = 'return await withPersonalDataWrite(owner.user_id, async () => {';
const end = '      });\n    } catch (error) {';
assert.equal(fixed.split(call).length, 2, 'one fence call must be planted');
assert.equal(fixed.split(end).length, 2, 'one callback end must be planted');
const mutant = fixed.replace(call, 'return await (async () => {').replace(end, '      })();\n    } catch (error) {');
const hash = source => createHash('sha256').update(source).digest('hex');

try {
  writeFileSync(writer, mutant);
  const run = spawnSync(process.execPath, ['--import', 'tsx', 'tla/user-removal-fence/reproduce-email-proofs.mjs'], {
    cwd: root, env: process.env, encoding: 'utf8',
  });
  process.stdout.write(run.stdout ?? '');
  process.stderr.write(run.stderr ?? '');
  assert.equal(run.error, undefined);
  assert.equal(run.signal, null);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /AssertionError.*ADR 0014: disabled owner must not receive a refresh-generation write/);
  console.log(JSON.stringify({ mutation: 'remove enabled-user fence; keep queue and account lock', caught: true,
    fixedSha256: hash(fixed), mutantSha256: hash(mutant) }));
} finally {
  writeFileSync(writer, fixed);
  assert.equal(readFileSync(writer, 'utf8'), fixed, 'restore the fixed source');
}

const restored = spawnSync(process.execPath, ['--import', 'tsx', 'tla/user-removal-fence/reproduce-email-proofs.mjs'], {
  cwd: root, env: process.env, encoding: 'utf8',
});
process.stdout.write(restored.stdout ?? '');
process.stderr.write(restored.stderr ?? '');
assert.equal(restored.error, undefined);
assert.equal(restored.signal, null);
assert.equal(restored.status, 0, 'the restored source must pass the same regression');
