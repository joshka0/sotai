// SCIM gate (layers L1 to L3). Boots the real server against PostgreSQL in
// Docker Compose with FOLIO_SCIM_TOKEN set, builds the state through real HTTP
// routes, runs one check per item of FAILURE-LIST.md and the Microsoft
// sample requests, and writes e2e/scim/report.md.
//
//   npm run gate:scim
//
// Exit 0 only when every check passes, no check is blocked, and the setup
// had no problem. See README.md.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { GateSetupError, ROOT, SCIM_TOKEN, ServerTarget } from '../authz-http/harness.ts';
import { convertChecks } from './checks-convert.ts';
import { credentialChecks } from './checks-credentials.ts';
import { groupChecks } from './checks-groups.ts';
import { groupWriteChecks } from './checks-groupwrite.ts';
import { pagingChecks } from './checks-paging.ts';
import { patchChecks } from './checks-patch.ts';
import { provisionChecks } from './checks-provision.ts';
import { transportChecks } from './checks-transport.ts';
import { userChecks } from './checks-users.ts';
import { databaseDownCheck, noTokenCheck } from './fault.ts';
import { Fixture } from './seed.ts';
import { World } from './world.ts';
import { ORIGIN, runCheck, ScimClient, type Outcome, type Verdict } from './scim.ts';

const REPORT = join(ROOT, 'e2e/scim/report.md');

const REPRODUCE = 'npm run gate:scim';

// Items that HTTP cannot check with this stack. README.md says why.
const NOT_COVERED: Record<number, string> = {};

function git(...args: string[]) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function failureItems(): Map<number, string> {
  const text = readFileSync(join(ROOT, 'e2e/scim/FAILURE-LIST.md'), 'utf8');
  const items = new Map<number, string>();

  for (const m of text.matchAll(/^(\d+)\. (.+)$/gm)) items.set(Number(m[1]), m[2]);

  return items;
}

const rank: Record<Verdict, number> = { PASS: 0, BLOCKED: 1, FAIL: 2 };

function report(outcomes: Outcome[], problems: string[], describeTarget: string[]): { text: string; pass: boolean } {
  const items = failureItems();
  const rows: string[] = [];
  let unlisted = 0;

  for (const [n, text] of items) {
    const mine = outcomes.filter((o) => o.check.items.includes(n));

    if (mine.length === 0) {
      const why = NOT_COVERED[n];

      if (!why) unlisted++;
      rows.push(`| ${n} | ${text.replaceAll('|', '\\|')} | ${why ? 'NOT COVERED' : 'NO CHECK'} | ${why ? 'see README' : ''} |`);
      continue;
    }

    const worst = mine.reduce((a, o) => (rank[o.verdict] > rank[a] ? o.verdict : a), 'PASS' as Verdict);
    rows.push(`| ${n} | ${text.replaceAll('|', '\\|')} | ${worst} | ${mine.map((o) => o.check.id).join(', ')} |`);
  }

  const bad = outcomes.filter((o) => o.verdict !== 'PASS');
  const pass = bad.length === 0 && problems.length === 0 && unlisted === 0;

  const lines = [
    '# SCIM gate (layers L1 to L3)',
    '',
    `Verdict: **${pass ? 'PASS' : 'FAIL'}**. ${outcomes.length - bad.length} of ${outcomes.length} checks pass; ${bad.filter((o) => o.verdict === 'FAIL').length} fail; ${bad.filter((o) => o.verdict === 'BLOCKED').length} blocked; ${problems.length} setup problems.`,
    '',
    `- Reproduce: \`${REPRODUCE}\``,
    `- Commit: ${git('rev-parse', 'HEAD')}${git('status', '--porcelain', '--', 'e2e/scim', 'server/authorization') === '' ? '' : ' (with uncommitted changes in e2e/scim or server/authorization)'}. Date: ${new Date().toISOString()}.`,
    ...describeTarget.map((l) => `- ${l}`),
    '',
    '## Failure list items',
    '',
    '| Item | Failure | Result | Checks |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    '## Checks',
    '',
    '| Check | Items | Result | What it proves |',
    '| --- | --- | --- | --- |',
    ...outcomes.map((o) => `| ${o.check.id} | ${o.check.items.join(', ') || 'Microsoft sample or weak form'} | ${o.verdict} | ${o.check.title.replaceAll('|', '\\|')} |`),
  ];

  if (bad.length) {
    lines.push('', '## Failures and blocked checks', '');

    for (const o of bad) lines.push(`### ${o.check.id}: ${o.verdict}`, '', o.check.title, '', '```text', o.detail.slice(0, 1500), '```', '');
  }

  if (problems.length) lines.push('', '## Setup problems', '', ...problems.map((p) => `- ${p}`), '');
  lines.push('', '## Not covered', '', ...(Object.keys(NOT_COVERED).length ? Object.entries(NOT_COVERED).map(([n, why]) => `- Item ${n}: ${why}`) : ['- No failure list item. README.md lists what the list does not name.']), '');

  return { text: lines.join('\n'), pass };
}

async function main(): Promise<number> {
  const server = new ServerTarget();
  const outcomes: Outcome[] = [];
  let problems: string[] = [];

  try {
    await server.open();

    // Item 1 needs a server without the token; it runs before the real server starts.
    const noToken = noTokenCheck();
    outcomes.push(await runCheck(noToken.check));

    await server.reset();
    const scim = new ScimClient(ORIGIN, SCIM_TOKEN);
    const fx = new Fixture(scim);
    await fx.build();
    problems = fx.problems;

    const clients = () => [scim, noToken.client];
    const groups = groupChecks(fx, scim);
    const world = new World(fx, scim);
    const transport = transportChecks(fx, scim, clients);

    const ordered = [
      ...groups.reads,
      ...userChecks(fx, scim),
      ...pagingChecks(fx, scim),
      ...transport.early,
      ...groups.writes,
      // The write checks add users and groups, so they run after every check that counts them.
      ...provisionChecks(world),
      ...convertChecks(world),
      ...credentialChecks(world),
      ...patchChecks(world),
      ...groupWriteChecks(world),
      transport.refusals,
      databaseDownCheck(fx, scim),
      ...transport.sweeps,
    ];

    for (const check of ordered) {
      const outcome = await runCheck(check);
      console.log(`${outcome.verdict}\t${check.id}\t${check.title}`);
      outcomes.push(outcome);
    }
  } finally {
    await server.close();
  }

  outcomes.sort((a, b) => a.check.id.localeCompare(b.check.id, undefined, { numeric: true }));
  const { text, pass } = report(outcomes, problems, server.describe());
  writeFileSync(REPORT, text);
  console.log(`${pass ? 'PASS' : 'FAIL'}: ${outcomes.filter((o) => o.verdict === 'PASS').length}/${outcomes.length} checks`);
  console.log(`report: ${relative(ROOT, REPORT)}`);
  console.log(`reproduce: ${REPRODUCE}`);

  return pass ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (e) {
  if (!(e instanceof GateSetupError)) throw e;
  console.error(`FAIL: ${e.message}`);
  writeFileSync(REPORT, `# SCIM gate (layers L1 to L3)\n\nVerdict: **FAIL**: ${e.message}\n\nReproduce: \`${REPRODUCE}\`\n`);
  process.exitCode = 1;
}
