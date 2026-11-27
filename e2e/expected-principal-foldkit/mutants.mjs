import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');

const evidence = process.env.FOLDKIT_TEST_EVIDENCE;

if (!evidence) throw new Error('Set FOLDKIT_TEST_EVIDENCE');

const mutations = [
  [
    'F01',
    'web/src/app/fk/root/program.tsx',
    'sessionResources.retireNow(generation), next.auth.phase.state.user.id);',
    'sessionResources.retireNow(generation), undefined);',
  ],
  ['F02', 'web/src/app/principalFetch.ts', 'headers.set(EXPECTED_PRINCIPAL_HEADER, expected);', "headers.set(EXPECTED_PRINCIPAL_HEADER, 'anonymous');"],
  [
    'F03',
    'web/src/app/principalFetch.ts',
    "if (response.status === 401 && expected !== 'anonymous') signalUnauthorized(stamp);",
    "if (response.status === 401 && expected !== 'anonymous') signalUnauthorized(captureSession());",
  ],
  ['F04', 'web/src/app/fk/session/unauthorized.ts', '  active.retired = true;\n  changed();', '  changed();\n  active.retired = true;'],
  ['F05', 'web/src/app/PrincipalWebsocketProvider.ts', '    this.stamp = captureSession();', '    this.stamp = null;'],
  ['F05-stale-send', 'web/src/app/PrincipalWebsocketProvider.ts', 'if (this.stamp ? !isCurrentSession(this.stamp) : isPrincipalRetired()) {', 'if (false) {'],
  ['F06', 'web/src/app/PrincipalWebsocketProvider.ts', 'disableBc: true,', 'disableBc: false,'],
  ['F07', 'web/src/app/notifications/socket.ts', 'const url = notificationsSocketUrl();', "const url = notificationsSocketUrl('anonymous');"],
  ['F07-retire-replacement', 'web/src/app/notifications/socket.ts', 'signalUnauthorized(stamp); return;', 'signalUnauthorized(captureSession()); return;'],
  [
    'F08',
    'web/src/app/fk/session/update.ts',
    "pending: false,\n      phase: { _tag: 'Retiring', generation, reason, released: false, failed: false, recovery: 'retry' } },\n    commands: [ReleaseSession({ generation })],",
    "pending: true,\n      phase: { _tag: 'Checking' } },\n    commands: [ReleaseSession({ generation }), ReadSession({ sequence: model.sequence + 1 })],",
  ],
  [
    'F09',
    'web/src/app/fk/api/session.ts',
    'const expected = principalDeclaration(currentSessionPrincipal() ?? null);',
    'const expected = principalDeclaration(null);',
  ],
  [
    'F10',
    'web/src/app/offline/localPages.ts',
    '  const ownerId = captureUserId();\n  await localPagesReady();',
    '  await localPagesReady();\n  const ownerId = captureUserId();',
  ],
  ['F11', 'web/src/app/offline/dirtyDocs.ts', 'const key = ownerKey(ownerId, pageId);', 'const key = ownerKey(undefined, pageId);', 2],
  ['F12', 'web/src/app/offline/db.ts', '...legacy.map(value => ({ ...value, ownerId: undefined }))', '...legacy.map(value => ({ ...value }))'],
  [
    'F13',
    'web/src/app/offline/db.ts',
    "request.onblocked = () => { blocked = true; reject(new Error('indexedDB open blocked')); };",
    "request.onblocked = () => { blocked = false; reject(new Error('indexedDB open blocked')); };",
  ],
  ['F14', 'web/src/app/offline/ydocPersistence.ts', 'return `sotai-y2:${ownerKey(ownerId, pageId)}`;', 'return `sotai-y-${pageId}`;'],
  [
    'F15',
    'web/src/app/offline/retirementRecovery.ts',
    "tuple.length === 2 && tuple[0] === documentUserId() && typeof tuple[1] === 'string'",
    "tuple.length === 2 && typeof tuple[1] === 'string'",
  ],
  [
    'F16',
    'web/src/app/offline/retirementRecovery.ts',
    "if (state.user?.id !== principal) throw new Error('The session identity changed');",
    'void state; void principal;',
  ],
  ['F17', 'web/src/app/offline/ownership.ts', 'return isOwnerId(record.ownerId) && record.ownerId === documentUserId();', 'return true;'],
  [
    'F18',
    'web/src/app/fk/session/update.ts',
    "if (!state.user || state.user.id !== model.phase.state.user.id) return retire(model, 'IdentityChanged');",
    "if (!state.user) return retire(model, 'IdentityChanged');",
  ],
  ['F19', 'web/src/app/api-transport.ts', 'if (!isReadRequest({ method }) && isNetworkError(error))', 'if (!isReadRequest({ method }))'],
  ['F20', 'shared/expectedPrincipal.ts', "return actual.kind !== 'anonymous' && actual.userId === userId ? undefined : 'mismatch';", 'return undefined;'],
  ['F20-queue', 'server/auth/writeAdmission.ts', 'if (!request?.identity) return;', 'return;'],
  ['F20-commit', 'server/db/pool.ts', "if (result.command !== 'COMMIT') throw new Error('SQL transaction did not commit');", 'void result;'],
  [
    'F20-auth-commit',
    'server/authorization/store.ts',
    "if (commit.command !== 'COMMIT') throw new Error('authorization transaction did not commit');",
    'void commit;',
  ],
  ['F20-publication', 'server/content/pageContent.ts', '    afterCommit(after);', '    after();'],
  ['F21', 'web/src/app/sidebar/page/importCommand.ts', "await principalFetch('/api/import/markdown',", "await fetch('/api/import/markdown',"],
];

const selected = process.argv.slice(2);

const receipts = [];

for (const [id, relative, old, replacement, expectedCount = 1] of mutations) {
  if (selected.length && !selected.includes(id)) continue;
  const filename = path.join(root, relative);
  const original = fs.readFileSync(filename, 'utf8');
  const count = original.split(old).length - 1;

  if (count !== expectedCount) throw new Error(`${id} expected ${expectedCount} matches, got ${count}`);
  const mutant = original.split(old).join(replacement);
  const directory = path.join(evidence, id);
  fs.mkdirSync(directory, { recursive: true });

  if (fs.existsSync(path.join(directory, 'browser.json')) || fs.existsSync(path.join(directory, 'server.json')))
    throw new Error(`${id}: use a fresh evidence directory`);
  process.stdout.write(`Starting ${id}\n`);
  fs.writeFileSync(path.join(directory, 'mutation.json'), JSON.stringify({ id, file: relative, old, replacement }, null, 2));
  let result;

  try {
    fs.writeFileSync(filename, mutant);

    const serverCase =
      id === 'F20'
        ? ['server/expectedPrincipal.acceptance.test.ts', 'EP-02/05/22']
        : id === 'F20-queue'
          ? ['server/expectedPrincipal.acceptance.credentials.test.ts', 'EP-66 a session revoked']
          : id === 'F20-commit'
            ? ['server/expectedPrincipal.acceptance.completion.test.ts', 'EP-84']
            : id === 'F20-auth-commit'
              ? ['server/expectedPrincipal.acceptance.rooms.test.ts', 'EP-84']
              : id === 'F20-publication'
                ? ['server/expectedPrincipal.acceptance.rooms.test.ts', 'EP-80']
                : null;

    const binary = serverCase ? 'vitest' : 'playwright';

    const args = serverCase
      ? [
          'run',
          serverCase[0],
          '-t',
          serverCase[1],
          '--maxWorkers=1',
          '--hookTimeout=60000',
          '--testTimeout=60000',
          '--reporter=json',
          `--outputFile=${directory}/server.json`,
        ]
      : ['test', '--config', 'e2e/expected-principal-foldkit/playwright.config.ts', '--grep', `${id.split('-')[0]} `, '--timeout', '30000'];

    result = spawnSync(path.join(root, 'node_modules/.bin', binary), args, {
      cwd: root,
      env: { ...process.env, FOLDKIT_TEST_EVIDENCE: directory },
      encoding: 'utf8',
      timeout: 600_000,
    });
    fs.writeFileSync(path.join(directory, 'run.log'), (result.stdout ?? '') + (result.stderr ?? ''));
    fs.writeFileSync(path.join(directory, 'exit'), `${result.status}\n`);
    const reportPath = path.join(directory, serverCase ? 'server.json' : 'browser.json');
    const report = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;

    const failures = serverCase
      ? (report?.testResults ?? []).flatMap((file) => (file.assertionResults ?? []).flatMap((test) => test.failureMessages ?? []))
      : browserFailures(report);

    const harnessFailure = failures.some((message) =>
      /Execution context was destroyed|Failed to fetch dynamically imported module|Target page, context or browser has been closed/.test(message),
    );

    const caught = Boolean(failures.length && !harnessFailure && (serverCase ? report?.numFailedTests > 0 : report?.stats?.unexpected > 0));
    receipts.push({ id, file: relative, exit: result.status, caught, harnessFailure, failures, stats: report?.stats ?? { failed: report?.numFailedTests } });
    process.stdout.write(`${id} exit=${result.status} caught=${caught}\n`);
  } finally {
    if (fs.readFileSync(filename, 'utf8') !== mutant) throw new Error(`${id}: product file changed during mutation; refuse overwrite`);
    fs.writeFileSync(filename, original);
    fs.writeFileSync(path.join(evidence, 'mutations.json'), JSON.stringify(receipts, null, 2));
  }
}

process.exitCode = receipts.every((receipt) => receipt.caught) ? 0 : 1;

function browserFailures(report) {
  const failures = [];

  function visit(suite) {
    for (const spec of suite?.specs ?? [])
      for (const test of spec.tests ?? []) for (const result of test.results ?? []) for (const error of result.errors ?? []) failures.push(error.message ?? '');

    for (const nested of suite?.suites ?? []) visit(nested);
  }

  visit(report);

  return failures;
}
