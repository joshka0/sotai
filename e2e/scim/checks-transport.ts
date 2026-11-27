// Failure list items 2 to 8: authentication, content types, malformed
// bodies, error bodies, refusal reasons. Items 6 and 7 are sweeps over every
// response that the run recorded, so they run last.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Fixture } from './seed.ts';
import {
  describe, ERROR_SCHEMA, expectList, expectScimError, expectStatus, GROUP_SCHEMA, isScimType, need, patchOp, query, SCIM_JSON, V2,
  type Check, type Opts, type Res, type ScimClient,
} from './scim.ts';

export function transportChecks(fx: Fixture, scim: ScimClient, allClients: () => ScimClient[]): { early: Check[]; refusals: Check; sweeps: Check[] } {
  const groupUrl = (key: string) => `${V2}/Groups/${encodeURIComponent(key)}`;
  const userUrl = (id: string) => `${V2}/Users/${encodeURIComponent(id)}`;
  const filterGroups = async (filter: string) => expectList(await scim.get(`${V2}/Groups${query({ filter })}`), `groups filtered by ${filter}`);

  const early: Check[] = [
    {
      id: '2', items: [2], title: 'A wrong, missing or non-Bearer token is refused with 401, and nothing changes',
      async run() {
        const alice = need(fx.ms.alice, 'alice did not sign in');
        const council = need(fx.key.council, 'group "Security Council" was not created');
        const platform = need(fx.key.platform, 'group "Platform Engineering" was not created');
        const token = scim.token;

        const requests: Array<[string, string, unknown?]> = [
          ['GET', `${V2}/Users`],
          ['GET', `${V2}/Groups`],
          ['GET', userUrl(alice.id)],
          ['GET', groupUrl(council)],
          ['POST', `${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId: randomUUID(), displayName: 'Unauthorized Intruders' }],
          ['PATCH', userUrl(alice.id), patchOp('Replace', 'active', false)],
          ['DELETE', userUrl(alice.id)],
          ['PATCH', groupUrl(platform), patchOp('Replace', 'displayName', 'Hijacked')],
          ['DELETE', groupUrl(council)],
        ];

        const credentials: Array<[string, string | null]> = [
          ['no Authorization header', null],
          ['a wrong token', 'Bearer wrong-token-value'],
          ['the token minus its last character', `Bearer ${token.slice(0, -1)}`],
          ['the token plus a character', `Bearer ${token}x`],
          ['the token in other case', `Bearer ${token.toUpperCase()}`],
          ['Basic with the token', `Basic ${Buffer.from(token).toString('base64')}`],
          ['the token without a scheme', token],
          ['Token scheme', `Token ${token}`],
          ['Bearer with no token', 'Bearer'],
          ['Bearer with an empty token', 'Bearer '],
          ['the literal undefined', 'Bearer undefined'],
        ];

        for (const [method, path, body] of requests) {
          for (const [label, authorization] of credentials) {
            const r = await scim.request(method, path, { body, authorization });
            assert.equal(r.status, 401, `${method} ${path} with ${label} must answer 401; ${describe(r)}`);
          }

          const viaQuery = await scim.request(method, `${path}${path.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`, { body, authorization: null });
          assert.equal(viaQuery.status, 401, `${method} ${path} with the token in the query string must answer 401; ${describe(viaQuery)}`);
        }

        // Nothing changed.
        const after = await scim.get(userUrl(alice.id));
        expectStatus(after, [200], 'alice after the refused requests');
        assert.strictEqual(after.body.active, true, 'a refused PATCH disabled alice');
        assert.equal((await filterGroups('displayName eq "Unauthorized Intruders"')).totalResults, 0, 'a refused POST created a group');
        assert.equal((await filterGroups('displayName eq "Hijacked"')).totalResults, 0, 'a refused PATCH renamed a group');
        expectStatus(await scim.get(groupUrl(council)), [200], 'the group a refused DELETE targeted');
      },
    },
    {
      id: '3', items: [3], title: 'A 401 answer is a SCIM error body of type application/scim+json',
      async run() {
        for (const authorization of [null, 'Bearer wrong-token-value']) {
          const r = await scim.get(`${V2}/Users`, { authorization });
          expectScimError(r, 401, `401 for ${authorization ?? 'no credential'}`);
          assert.ok(isScimType(r), `the 401 content type is ${r.type}, not ${SCIM_JSON}`);
        }
      },
    },
    {
      id: '4', items: [4], title: 'A body sent as application/scim+json is accepted and parsed',
      async run() {
        for (const [contentType, name] of [[SCIM_JSON, 'Content Type Plain'], [`${SCIM_JSON}; charset=utf-8`, 'Content Type Charset']]) {
          const externalId = randomUUID();
          const r = await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId, displayName: name }, { contentType });
          expectStatus(r, [201], `POST /Groups as ${contentType}`);
          fx.groups.set(externalId, name);
          assert.equal((await scim.get(groupUrl(externalId))).body?.displayName, name, `the ${contentType} body was not parsed`);
        }

        const dave = need(fx.ms.dave, 'dave did not sign in');

        try {
          expectStatus(await scim.patch(userUrl(dave.id), patchOp('Replace', 'active', false)), [200, 204], 'PATCH as application/scim+json');
          assert.strictEqual((await scim.get(userUrl(dave.id))).body?.active, false, 'the PATCH body was not applied');
        } finally {
          await scim.patch(userUrl(dave.id), patchOp('Replace', 'active', true));
        }
      },
    },
    {
      id: '5', items: [5], title: 'A malformed JSON body answers 400 invalidSyntax, not 500',
      async run() {
        const alice = need(fx.ms.alice, 'alice did not sign in');
        const broken = '{"schemas": ["urn:ietf:params:scim:schemas:core:2.0:Group"], "displayName": "Broken Json Group", ';

        const cases: Array<[string, string, Opts]> = [
          ['POST', `${V2}/Groups`, { body: broken, contentType: SCIM_JSON }],
          ['POST', `${V2}/Groups`, { body: broken, contentType: 'application/json' }],
          ['PATCH', userUrl(alice.id), { body: '{"Operations": [{"op": "Replace", ', contentType: SCIM_JSON }],
        ];

        for (const [method, path, opts] of cases) expectScimError(await scim.request(method, path, opts), 400, `${method} ${path} with malformed JSON as ${opts.contentType}`, 'invalidSyntax');
        assert.equal((await filterGroups('displayName eq "Broken Json Group"')).totalResults, 0, 'a malformed body created a group');
      },
    },
  ];

  const refusals: Check = {
    id: '8', items: [8], title: 'A refused SCIM write keeps its reason code',
    async run() {
      const { local, localGroup } = fx;
      const platform = need(fx.key.platform, 'group "Platform Engineering" was not created');
      const carol = need(fx.ms.carol, 'carol did not sign in');
      // A path that names a missing user or group answers 404 without a kernel reason
      // (CONTRACT.md decision 16); every other refusal keeps its reason.
      const missing = new Set(['PATCH /Users/:id of an unknown user', 'DELETE /Users/:id of a removed user']);

      const attempts: Array<[string, () => Promise<Res>]> = [
        ['POST /Groups with the key of a live group', () => scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId: platform, displayName: 'Platform Duplicate' })],
        ['DELETE /Groups/everyone', () => scim.delete(groupUrl('everyone'))],
        ['PATCH /Users/:id of an unknown user', () => scim.patch(userUrl(randomUUID()), patchOp('Replace', 'active', false))],
        ['DELETE /Users/:id of a removed user', () => scim.delete(userUrl(carol.id))],
        ['DELETE /Groups/:key of a local group', () => scim.delete(groupUrl(need(localGroup, 'no local group').key))],
        ['PATCH /Groups/:key of a local group', () => scim.patch(groupUrl(need(localGroup, 'no local group').key), patchOp('Replace', 'displayName', 'Renamed By Sync'))],
        ['PATCH /Users/:id of a local account', () => scim.patch(userUrl(need(local, 'no local account').id), patchOp('Replace', 'active', false))],
      ];

      let withReason = 0;

      for (const [label, send] of attempts) {
        const r = await send();

        if (missing.has(label)) {
          expectScimError(r, 404, label);
          assert.equal(r.body.reason, undefined, `${label}: a missing target must answer 404 without a kernel reason; ${describe(r)}`);
          continue;
        }

        if (r.status < 300) {
          if (label.startsWith('POST')) fx.groups.set(platform, 'Platform Duplicate');
          continue;
        }

        assert.ok(r.status < 500, `${label} answered ${r.status}; ${describe(r)}`);
        assert.ok(typeof r.body?.reason === 'string' && r.body.reason.length > 0, `${label}: the refusal lost its reason code; ${describe(r)}`);
        withReason++;
      }

      need(withReason > 0 ? true : undefined, 'no SCIM write was refused with a kernel reason, so that refusal path was not exercised');
    },
  };

  const sweeps: Check[] = [
    {
      id: '6', items: [6], title: 'Every SCIM response with a body, success or error, is application/scim+json',
      async run() {
        const all = allClients().flatMap((c) => c.log).filter((r) => r.status !== 204);
        assert.ok(all.length > 200, `positive control: the run recorded ${all.length} responses`);
        const wrong = all.filter((r) => !isScimType(r));
        assert.deepEqual(wrong.slice(0, 5).map((r) => `${r.method} ${r.path} -> ${r.status} ${r.type}`), [], `${wrong.length} of ${all.length} responses are not ${SCIM_JSON}`);
      },
    },
    {
      id: '7', items: [7], title: 'Every error body has the Error schema and status as a string',
      async run() {
        const errors = allClients().flatMap((c) => c.log).filter((r) => r.status >= 400);
        assert.ok(errors.length > 50, `positive control: the run recorded ${errors.length} error responses`);
        const bad = errors.filter((r) => !(Array.isArray(r.body?.schemas) && r.body.schemas.includes(ERROR_SCHEMA) && r.body.status === String(r.status)));
        assert.deepEqual(bad.slice(0, 5).map((r) => `${r.method} ${r.path} -> ${r.status} ${r.text.slice(0, 120)}`), [], `${bad.length} of ${errors.length} error responses lack the Error schema or a string status`);
      },
    },
  ];

  return { early, refusals, sweeps };
}
