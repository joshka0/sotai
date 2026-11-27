import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { createPublicKey } from 'node:crypto';
import { jwtVerify } from 'jose';
import { FakeEntra, APP_ID, ISSUER, ORIGIN, TENANT } from '../entra/fakeEntra.ts';
import { ROOT, Stack } from '../entra/stack.ts';
import { World } from '../entra/world.ts';
import { ENV, Client, HarnessError, fixture, object } from './client.ts';
import { cases, fixtures } from './cases.ts';

const { values: { only } } = parseArgs({ options: { only: { type: 'string' } } });

const ids = ['E01','E02','E03','E04','E05','E06','E07','E08','E09','R01','R02','R03','R04','R05','R06','R07','S01','S02','S03','S04'];

const filter = only?.split(',');

assert.ok(!filter || filter.every(id => ids.includes(id)), '--only must use failure-list ids');

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(ROOT, 'artifacts/entra-delegated', stamp);

fs.mkdirSync(folder, { recursive: true });

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const command = `node --import tsx e2e/entra-delegated/run.ts${only ? ` --only=${only}` : ''}`;

type Result = { id: string; name: string; status: 'PASS' | 'RED' | 'HARNESS_ERROR'; error?: string; observations: Client['observations'] };

const results: Result[] = [];

let cleanupDone = false;

const fake = new FakeEntra(), stack = new Stack(folder);

let world: World | undefined;

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'HARNESS_ERROR'].map(status => [status, results.filter(result => result.status === status).length]));
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify({ source, command, cleanupDone, totals, results }, null, 2) + '\n');

  const rows = ids.map(id => {
    const cases = results.filter(result => result.id === id);

    return `| ${id} | ${cases.length} | ${cases.length ? [...new Set(cases.map(result => result.status))].join(', ') : 'NOT RUN'} |`;
  });

  fs.writeFileSync(path.join(folder, 'report.md'), ['# Delegated Entra acceptance', '', `Source: \`${source}\`.`, `Command: \`${command}\`.`, `Cleanup complete: ${cleanupDone}.`, '', '| Row | Checks | Result |', '|---|---:|---|', ...rows, '', '| Row | Check | Result | Failure |', '|---|---|---|---|', ...results.map(result => `| ${result.id} | ${result.name} | ${result.status} | ${(result.error ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 500)} |`)].join('\n') + '\n');
}

async function verifyFake() {
  const response = await fetch(`${ISSUER}/.well-known/openid-configuration`);
  assert.equal(response.status, 200);
  const metadata = object(await response.json());
  const uri = new URL(String(metadata.jwks_uri)); assert.equal(uri.origin, ORIGIN);
  const jwks = object(await (await fetch(uri)).json());
  const first = Array.isArray(jwks.keys) ? object(jwks.keys[0]) : {};
  const key = createPublicKey({ key: { kty: String(first.kty), n: String(first.n), e: String(first.e) }, format: 'jwk' });
  const jwt = fake.accessToken({ oid: 'fixture-oid', azp: 'fixture-caller', scp: 'Sotai.Write' });
  const verified = await jwtVerify(jwt, key, { issuer: ISSUER, audience: APP_ID, algorithms: ['RS256'] });
  assert.equal(verified.payload.tid, TENANT);
  assert.equal(verified.payload.oid, 'fixture-oid');
  assert.equal(verified.payload.scp, 'Sotai.Write');
  fake.keySetAvailable = false;

  try { assert.equal((await fetch(uri)).status, 503); } finally { fake.keySetAvailable = true; }

  assert.equal((await fetch(uri)).status, 200);
}

try {
  await fixture('fake OIDC/JWKS', async () => { await fake.listen(); await verifyFake(); });
  await fixture('private Entra stack', async () => { await stack.open(); await stack.instance('delegated', ENV); });
  world = await fixture('bootstrap user', () => new World(stack, fake, 'delegated').open());
  const c = new Client(world, fake);
  const f = await fixture('people, access, socket, PAT and OAuth controls', () => fixtures(c));
  results.push({ id: 'FIXTURE', name: 'signed JWT, outage, real OIDC, PAT, OAuth, access and socket controls', status: 'PASS', observations: c.observations });

  for (const test of cases(c, f).filter(test => !filter || filter.includes(test.id))) {
    c.observations = [];
    console.log(`START ${test.id} ${test.name}`);
    let status: Result['status'] = 'PASS', error: string | undefined;

    try { await test.run(); }
    catch (caught) {
      status = caught instanceof HarnessError ? 'HARNESS_ERROR' : caught instanceof assert.AssertionError ? 'RED' : 'HARNESS_ERROR';
      error = caught instanceof Error ? `${caught.name}: ${caught.message}` : String(caught);
    }

    results.push({ id: test.id, name: test.name, status, error, observations: c.observations });
    console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
    report();
  }
} catch (error) {
  results.push({ id: 'SETUP', name: 'fixture setup', status: 'HARNESS_ERROR', error: error instanceof Error ? error.stack : String(error), observations: [] });
  console.error(error);
} finally {
  for (const close of [() => world?.close(), () => stack.close(), () => fake.close()]) {
    try { await close(); } catch (error) { results.push({ id: 'CLEANUP', name: 'owned resources', status: 'HARNESS_ERROR', error: String(error), observations: [] }); }
  }

  cleanupDone = !results.some(result => result.id === 'CLEANUP');
  report();
}

console.log(`Receipt: ${path.join(folder, 'results.json')}`);

process.exitCode = results.length > 1 && results.every(result => result.status === 'PASS') ? 0 : 1;
