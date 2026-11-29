import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { z } from 'zod';
import { setUpTestSchema } from '../../server/db/testSchema.js';
import { getPool } from '../../server/db/pool.js';
import { createUser } from '../../server/fixture.js';
import { authConfig, __resetAuthConfigForTests } from '../../server/auth/config.js';
import { verifyDelegatedToken } from '../../server/auth/entraDelegated.js';
import { credentialHolds, resolveIdentity } from '../../server/auth/identity.js';
import { transaction, AUTHORIZATION_QUEUE_NAMESPACE } from '../../server/authorization/store.js';

const mode = process.argv[2];
if (mode !== 'jwks' && mode !== 'discovery') throw new Error('Use jwks or discovery');

const pair = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(pair.publicKey), alg: 'RS256', use: 'sig', kid: 'repro-key' };
let origin = '';
let stalledPath: string | undefined;
const arrived = Promise.withResolvers<void>();
let networkRequests = 0;
const server = http.createServer((request, response) => {
  const answer = () => {
    response.setHeader('content-type', 'application/json');
    if (request.url === '/failed-discovery') {
      response.writeHead(503).end('{}');
    } else {
      response.end(JSON.stringify(request.url === '/keys' ? { keys: [jwk] } : { jwks_uri: `${origin}/keys` }));
    }
  };
  if (request.url === stalledPath) {
    networkRequests++;
    arrived.resolve();
    // This is the measured endpoint fault, not a product retry or wait.
    setTimeout(answer, 600);
  } else answer();
});
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const address = z.object({ port: z.number() }).parse(server.address());
origin = `http://127.0.0.1:${address.port}`;
const tenant = randomUUID();
const app = randomUUID();
const oid = randomUUID();
const issuer = `${origin}/issuer`;
process.env.FOLIO_SECRET = 'jwks-repro-only-secret-0123456789abcdef';
process.env.ENTRA_TENANT_ID = tenant;
process.env.ENTRA_CLIENT_ID = app;
process.env.ENTRA_CLIENT_SECRET = 'repro-only';
process.env.ENTRA_ISSUER = issuer;
process.env.ENTRA_DELEGATED_CLIENT_IDS = app;
__resetAuthConfigForTests();
const teardown = await setUpTestSchema();
const originalNow = Date.now;
try {
  const user = await createUser({ email: `jwks-${randomUUID()}@example.com`, name: 'JWKS caller', isAdmin: false });
  await getPool().query("INSERT INTO accounts (account_id, provider_id, user_id, updated_at) VALUES ($1, 'entra', $2, now())", [oid, user.id]);
  const token = await new SignJWT({ tid: tenant, azp: app, oid, scp: 'Folio.Write' })
    .setProtectedHeader({ alg: 'RS256', kid: 'repro-key' }).setIssuer(issuer).setAudience(app)
    .setExpirationTime('1h').sign(pair.privateKey);
  const headers = { authorization: `Bearer ${token}` };
  const identity = await resolveIdentity(headers, 'mcp');
  if (!identity) throw new Error('Fixture token did not resolve');
  const entra = authConfig().entra;
  if (!entra) throw new Error('Missing fixture config');
  if (mode === 'jwks') {
    // Expire jose's 10-minute JWKS cache without waiting ten real minutes.
    Date.now = () => originalNow() + 601_000;
    stalledPath = '/keys';
  } else {
    // A failed discovery leaves the module cache empty, as after an outage.
    await verifyDelegatedToken(token, { ...entra, discoveryUrl: `${origin}/failed-discovery` });
    stalledPath = '/issuer/.well-known/openid-configuration';
  }
  let lockStarted = 0;
  let lockHeldMs = 0;
  const work = transaction(async () => {
    lockStarted = performance.now();
    const valid = await credentialHolds(headers, identity, 'write');
    if (!valid) throw new Error('The valid original credential was refused');
    lockHeldMs = performance.now() - lockStarted;
  });
  const first = await Promise.race([arrived.promise.then(() => 'network'), work.then(() => 'finished')]);
  let queueWaitMs = 0;
  let availableDuringFetch = true;
  if (first === 'network') {
    const probe = await getPool().connect();
    try {
      await probe.query('BEGIN');
      availableDuringFetch = (await probe.query<{ available: boolean }>('SELECT pg_try_advisory_xact_lock($1, 0) AS available', [AUTHORIZATION_QUEUE_NAMESPACE])).rows[0].available;
      const start = performance.now();
      await probe.query('SELECT pg_advisory_xact_lock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]);
      queueWaitMs = performance.now() - start;
    } finally {
      await probe.query('ROLLBACK');
      probe.release();
    }
  }
  await work;
  console.log(JSON.stringify({ mode, networkRequests, availableDuringFetch, lockHeldMs, queueWaitMs }));
  if (!availableDuringFetch || networkRequests !== 0) process.exitCode = 1;
} finally {
  Date.now = originalNow;
  await teardown();
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
