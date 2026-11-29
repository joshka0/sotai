import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { Stack, ROOT } from './stack.mjs';
import { setup } from './fixtures.mjs';
import { WalFull } from './storage-full.mjs';
import { exportPrivacy } from './archive-privacy.mjs';
import { sha, key, save } from './protocol.mjs';

const { values } = parseArgs({
  options: { image: { type: 'string' }, source: { type: 'string', default: 'main' }, out: { type: 'string' }, port: { type: 'string', default: '5490' } },
});

assert.ok(values.image, '--image is required');

const folder = path.resolve(values.out ?? path.join(import.meta.dirname, 'artifacts', `calibration-${Date.now()}`));

fs.mkdirSync(folder, { recursive: true });

const stack = new Stack(folder, values.image, 'local', Number(values.port));

stack.source = execFileSync('git', ['rev-parse', values.source], { cwd: ROOT, encoding: 'utf8' }).trim();

const receipt = {
  command: `node e2e/content-ingest-mcp/calibrate.mjs ${process.argv.slice(2).join(' ')}`,
  source: stack.source,
  scope: 'fixture calibration only; no transfer tools exercised',
};

try {
  await stack.open();
  const c = await setup(stack, folder);
  c.evidence = [];
  const bytes = Buffer.from(`private-calibration-${key()}`);
  // This private operational row tests the export boundary without fabricating a product upload receipt.
  stack.sql(
    `CREATE TABLE ingest_mcp_private_control(id integer PRIMARY KEY,payload text NOT NULL); INSERT INTO ingest_mcp_private_control VALUES(1,'${bytes.toString()}')`,
  );
  const f = { actor: c.owner, target: c.target, bytes, s: { uploadId: `calibration-${key()}`, manifest: { sha256: sha(bytes) } } };
  await exportPrivacy(c, f);
  receipt.archivePrivacy = c.evidence;
  const before = stack.rows('SELECT id,payload FROM ingest_mcp_private_control ORDER BY id');
  receipt.walFull = await new WalFull(stack).run(async () => {
    let failed = false;

    try {
      stack.sql("INSERT INTO ingest_mcp_private_control VALUES(2,'unacknowledged write')");
    } catch (e) {
      if (typeof e.status !== 'number') throw e;
      failed = true;
    }

    assert.equal(failed, true, 'full WAL must refuse the ordinary write');

    return { writeRefused: true };
  });
  assert.deepEqual(stack.rows('SELECT id,payload FROM ingest_mcp_private_control ORDER BY id'), before, 'acknowledged data survives WAL recovery');
  receipt.acknowledgedDataSurvived = true;
  receipt.status = 'PASS';
} catch (e) {
  receipt.status = 'HARNESS_ERROR';
  receipt.error = stack.clean(e.message);
  process.exitCode = 1;
} finally {
  try {
    await stack.close();
    receipt.cleanupDone = true;
  } catch (e) {
    receipt.status = 'HARNESS_ERROR';
    receipt.cleanupDone = false;
    receipt.cleanupError = stack.clean(e.message);
    process.exitCode = 1;
  }

  receipt.commands = stack.commands;
  save(folder, 'calibration.json', receipt);
}

console.log(JSON.stringify({ status: receipt.status, cleanupDone: receipt.cleanupDone, error: receipt.error, receipt: path.join(folder, 'calibration.json') }));
