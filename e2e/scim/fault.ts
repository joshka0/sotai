// The two checks that need a changed server: a server without
// FOLIO_SCIM_TOKEN (item 1), and a server whose database is down (item 9).
// Both use the same Compose stack as the rest of the gate.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { serverEnvironment } from '../auth/api.ts';
import { ROOT, SCIM_TOKEN } from '../authz-http/harness.ts';
import type { Fixture } from './seed.ts';
import { describe, need, ORIGIN, ScimClient, V2, type Check } from './scim.ts';

// A server with every setting of the gate except FOLIO_SCIM_TOKEN. The
// environment is built from scratch, so a token in the shell cannot leak in.
async function startWithoutToken(password: string) {
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'development', ...serverEnvironment(true),
    DATABASE_URL: `postgresql://gate:${password}@127.0.0.1:5480/auth_gate`,
    REDIS_URL: 'redis://127.0.0.1:6380',
    FOLIO_SECRET: 'scim-gate-local-fixture-only-32-bytes-minimum',
    SENTRY_DSN: '', SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '',
  };

  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';

  for (const stream of [child.stdout, child.stderr]) stream?.on('data', (chunk: Buffer) => (output = (output + chunk.toString()).slice(-4000)));
  const deadline = Date.now() + 120_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) return { child, up: false, output: output.replaceAll(password, '[redacted]') };

    try {
      if ((await fetch(`${ORIGIN}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) return { child, up: true, output };
    } catch {
      // The listener is not open yet.
    }

    await delay(250);
  }

  return { child, up: false, output: output.replaceAll(password, '[redacted]') };
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  const gone = await Promise.race([once(child, 'exit').then(() => true), delay(5000).then(() => false)]);

  if (!gone) {
    child.kill('SIGKILL');
    await once(child, 'exit');
  }
}

export function noTokenCheck(): { check: Check; client: ScimClient } {
  const client = new ScimClient(ORIGIN, 'unused');

  const check: Check = {
    id: '1', items: [1], title: 'A server without FOLIO_SCIM_TOKEN refuses every SCIM request',
    async run() {
      const password = need(process.env.AUTH_GATE_DATABASE_PASSWORD, 'the gate database password is not set');
      const { child, up, output } = await startWithoutToken(password);

      try {
        if (!up) {
          // Refusing to start without the token is a valid way to refuse; any other exit proves nothing.
          need(output.includes('FOLIO_SCIM_TOKEN') ? true : undefined, `the server without a token did not start and did not name FOLIO_SCIM_TOKEN; log tail: ${output.slice(-500)}`);

          return;
        }

        const credentials: Array<string | null> = [null, 'Bearer undefined', 'Bearer null', 'Bearer ', 'Bearer', `Bearer ${SCIM_TOKEN}`, 'Bearer ""'];

        for (const authorization of credentials) {
          for (const route of ['Users', 'Groups']) {
            const r = await client.get(`${V2}/${route}`, { authorization });
            assert.ok([401, 403, 503].includes(r.status), `GET /${route} with ${authorization ?? 'no credential'} on a server without FOLIO_SCIM_TOKEN must be refused; ${describe(r)}`);
          }

          const post = await client.post(`${V2}/Groups`, { externalId: crypto.randomUUID(), displayName: 'Unconfigured Intruders' }, { authorization });
          assert.ok([401, 403, 503].includes(post.status), `POST /Groups with ${authorization ?? 'no credential'} on a server without FOLIO_SCIM_TOKEN must be refused; ${describe(post)}`);
        }
      } finally {
        await stop(child);
      }
    },
  };

  return { check, client };
}

// Item 9: stop the database container of the stack, ask for SCIM resources
// with the valid token, and read what the 5xx answers say. The container is
// found by its published port; a stopped database is a real fault, not a hook.
const LEAKS = /ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|postgres|\bpg\b|5480|127\.0\.0\.1|auth_gate|node_modules|\.[cm]?[jt]s:\d+|\n\s+at |\bSELECT\b|\bINSERT\b|\bDROP\b|password|stack/i;

export function databaseDownCheck(fx: Fixture, client: ScimClient): Check {
  return {
    id: '9', items: [9], title: 'A 5xx answer does not leak the internal error message',
    async run() {
      const alice = need(fx.ms.alice, 'alice did not sign in');
      const container = execFileSync('docker', ['ps', '-q', '--filter', 'publish=5480'], { encoding: 'utf8' }).trim();
      need(container || undefined, 'the database container was not found by its published port 5480');
      const secrets = [process.env.AUTH_GATE_DATABASE_PASSWORD ?? '', ROOT].filter(Boolean);
      const failures: string[] = [];
      let serverErrors = 0;
      execFileSync('docker', ['stop', '-t', '1', container], { stdio: 'ignore' });

      try {
        const probes: Array<() => ReturnType<ScimClient['get']>> = [
          () => client.get(`${V2}/Users`),
          () => client.get(`${V2}/Groups`),
          () => client.get(`${V2}/Users/${encodeURIComponent(alice.id)}`),
          () => client.post(`${V2}/Groups`, { externalId: crypto.randomUUID(), displayName: 'Database Down Group' }),
        ];

        for (const probe of probes) {
          try {
            const r = await probe();

            if (r.status < 500) continue;
            serverErrors++;
            const hit = LEAKS.exec(r.text)?.[0] ?? secrets.find((s) => r.text.includes(s));

            if (hit) failures.push(`${describe(r)} (matches ${JSON.stringify(hit)})`);
          } catch {
            // The server did not answer in time; that says nothing about its error text.
          }
        }
      } finally {
        execFileSync('docker', ['start', container], { stdio: 'ignore' });
      }

      assert.deepEqual(failures, [], 'a 5xx answer shows internal details');
      need(serverErrors > 0 ? true : undefined, 'the stopped database produced no 5xx answer, so no error text could be read');
    },
  };
}
