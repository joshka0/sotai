import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as h from '../content-store/harness.ts';
import { cases as inherited } from '../content-store/cases.ts';
import '../content-store/versions-structure.ts';
import '../content-store/structured.ts';
import { gitRemoval } from '../content-store/faults-import.ts';
import { test } from './cases.ts';

const kept = new Set([
  'B1',
  'B3',
  'B4',
  'W1',
  'W2',
  'W3',
  'W4',
  'W5',
  'W6',
  'D1',
  'D2',
  'D3',
  'D4',
  'V1',
  'V2',
  'V3',
  'V4',
  'V5',
  'V6',
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'F1',
]);

const timers = new Set(['V2', 'V3', 'V4', 'D4']);

export const carried = inherited.filter((c) => kept.has(c.id));

for (const c of carried.filter((c) => !timers.has(c.id)))
  test('T1', `${c.id}: ${c.name.replace(' and mirror bytes', ' bytes').replace('restore ignores poisoned trash file and keeps', 'restore keeps')}`, c.run);

test('T1', 'V2,V3,V4,D4: independent pages share the real timer observation window', async () => {
  const selected = carried.filter((c) => timers.has(c.id));

  const results = await Promise.all(
    selected.map(async (c) => {
      try {
        await c.run();

        return { id: c.id, status: 'PASS' };
      } catch (e) {
        return {
          id: c.id,
          status: e instanceof h.Prerequisite ? 'PREREQUISITE-RED' : e instanceof Error && e.name === 'AssertionError' ? 'RED' : 'HARNESS_ERROR',
          error: String(e),
        };
      }
    }),
  );

  h.note(`Independent timer cohort results: ${JSON.stringify(results)}`);
  const harness = results.filter((result) => result.status === 'HARNESS_ERROR');

  if (harness.length) throw new Error(JSON.stringify(harness));
  assert.ok(
    results.every((result) => result.status === 'PASS'),
    `timer cohort failed: ${JSON.stringify(results)}`,
  );
});

test('T1', 'I3: removed Git routes reject invalid and real commit SHAs; new space has no .git', async () => {
  const f = await h.fixture();
  await h.replace(f.id, '# Content\n\nNumeric history control\n');
  const v = (await h.versions(f.id))[0];
  assert.ok(v, 'numeric history control needs one version');
  h.c.ok(await h.c.http(h.routes.version(f.id, v.rev), 'GET', undefined, { cookie: h.manager.cookie }), 'numeric history positive control');
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  assert.match(sha, /^[a-f0-9]{40}$/);
  await gitRemoval({
    docId: f.id,
    sha,
    note: `A real checkout commit supplies SHA ${sha}; numeric revision GET succeeded. Greenfield data has no legacy page-to-SHA mapping.`,
  });
});
