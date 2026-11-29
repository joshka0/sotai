import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const [output, ...inputs] = process.argv.slice(2);

assert.ok(output && inputs.length, 'Usage: node merge-receipts.mjs <output.json> <results.json>...');

const receipts = inputs.map(file => {
  const bytes = fs.readFileSync(file);
  const data = JSON.parse(bytes.toString());
  assert.equal(typeof data.source, 'string', `${file}: missing source`);
  assert.ok(Array.isArray(data.selected) && Array.isArray(data.results), `${file}: missing cases`);
  assert.equal(data.cleanupDone, true, `${file}: cleanup incomplete`);
  assert.equal(data.dataAbsent, true, `${file}: disposable data remains`);
  assert.deepEqual(data.simulatorErrors, [], `${file}: simulator errors`);

  return { file: path.relative(path.dirname(output), file), sha256: createHash('sha256').update(bytes).digest('hex'), data };
});

const first = receipts[0].data;

const expected = new Set(first.selected);

assert.equal(expected.size, first.selected.length, 'duplicate selected case');

const accepted = new Map();

const environmentLimited = [];

const errors = [];

for (const receipt of receipts) {
  const r = receipt.data;
  assert.equal(r.source, first.source, 'cannot merge different source revisions');
  assert.equal(r.main, first.main, 'cannot merge different main revisions');
  assert.deepEqual(r.hashes, first.hashes, 'cannot merge different gate or dependency inputs');
  assert.ok(r.selected.every(id => expected.has(id)), 'later invocation introduces an unknown case');

  for (const result of r.results) {
    assert.ok(['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR'].includes(result.status), 'unknown raw status');
    const item = { ...result, receipt: receipt.file, receiptSha256: receipt.sha256 };

    if (result.status === 'HARNESS_ERROR' && result.attempts === 0 && result.error === '60-minute invocation budget') {
      environmentLimited.push({ ...item, classification: 'ENVIRONMENT-LIMITED', rawStatus: result.status });
      continue;
    }

    if (!expected.has(result.id)) { errors.push(item); continue; }

    assert.ok(!accepted.has(result.id), `${result.id}: repeated executed case; review the receipts separately`);
    accepted.set(result.id, item);
  }
}

const results = first.selected.map(id => accepted.get(id) ?? {
  id, status: 'ENVIRONMENT-LIMITED', attempts: 0, error: 'No completed attempt in the supplied receipts',
});

const totals = Object.fromEntries(['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR', 'ENVIRONMENT-LIMITED'].map(status => [status, [...results, ...errors].filter(r => r.status === status).length]));

const index = {
  kind: 'Case-level index of unchanged committed archive invocations', source: first.source, main: first.main,
  hashes: first.hashes, selected: first.selected, totals, results, invocationErrors: errors,
  environmentLimited, receipts: receipts.map(({ file, sha256, data }) => ({ file, sha256, command: data.command, totals: data.totals, uptime: data.uptime, cleanupDone: data.cleanupDone, dataAbsent: data.dataAbsent })),
  checksComplete: totals['ENVIRONMENT-LIMITED'] === 0 && totals.HARNESS_ERROR === 0,
};

fs.writeFileSync(output, JSON.stringify(index, null, 2) + '\n');

console.log(JSON.stringify({ output, totals, checksComplete: index.checksComplete }));
