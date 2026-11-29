// Rights, part 3 (A25-A29): which credential decides, principal admission, queued and stale state.
import { describe, expect, it } from 'vitest';
import { body, hasResults, kit, named, newPage, nodeAt, person, roleOf } from './fixture.ts';
import type { Person, Wire } from './world.ts';

const refused = (wire: Wire, statuses: number[] = [403]) => {
  expect(statuses, `${wire.status} ${wire.text.slice(0, 200)}`).toContain(wire.status);
  expect(hasResults(wire), 'a refusal carries no per-person results').toBe(false);
};

const granted = (wire: Wire, count = 1) => {
  expect(wire.status, wire.text.slice(0, 300)).toBe(200);
  expect(wire.body.results).toHaveLength(count);

  for (const r of wire.body.results) expect(r.status, wire.text).toBe('granted');
};

describe('A25 the presented bearer credential alone decides', () => {
  it('A25_a_valid_cookie_does_not_rescue_an_invalid_or_underpowered_token', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Rescue');
    const grantee = await w.person('Grantee');
    const payload = body({ id: page.id }, [person(grantee.email)], 'viewer');
    granted(await w.share(w.as(k.mgr), payload));
    await w.share(w.as(k.mgr), body({ id: page.id }, [person(grantee.email)], 'none'));
    const reader = await w.pat(k.mgr, ['read']);
    const editor = await w.member(k.space, 'editor');
    const editorToken = await w.pat(editor);
    const sequence = await w.logSequence();
    const withCookie = (token: string): { cookie: string; token: string } => ({ cookie: k.mgr.cookie, token });
    expect((await w.share(withCookie('folio_pat_not-a-real-token'), payload)).status, 'invalid token').toBe(401);
    refused(await w.share(withCookie(reader.token), payload));
    refused(await w.share({ cookie: k.mgr.cookie, token: editorToken.token }, payload));
    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, page.id)).toBe('status 404');
  });
});

describe('A26 write admission needs the live principal', () => {
  it('A26_cookie_writes_without_or_with_the_wrong_expected_principal_fail_and_the_right_one_works', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Principal');
    const grantee = await w.person('Grantee');
    const other = await w.person('OtherSession');
    const payload = body({ id: page.id }, [person(grantee.email)], 'viewer');
    const sequence = await w.logSequence();

    const cases: Array<[string, string | null, string]> = [
      ['missing', null, 'missing'],
      ['another user', `user:${other.id}`, 'mismatch'],
      ['anonymous', 'anonymous', 'mismatch'],
      ['malformed', 'banana', 'invalid'],
    ];

    for (const [label, principal, reason] of cases) {
      const wire = await w.share({ cookie: k.mgr.cookie, principal }, payload);
      expect(wire.status, `${label}: ${wire.text}`).toBe(409);
      expect(wire.body?.code, label).toBe('EXPECTED_PRINCIPAL_MISMATCH');
      expect(wire.body?.reason, label).toBe(reason);
    }

    const token = await w.pat(k.mgr);
    const wrongToken = await w.share(w.bearer(token.token), payload, { 'x-sotai-expected-principal': `user:${other.id}` });
    expect(wrongToken.status, wrongToken.text).toBe(409);
    const wrongMcp = await w.rawMcp({ Authorization: `Bearer ${token.token}`, 'x-sotai-expected-principal': `user:${other.id}` }, 'sotai_share_node', payload);
    expect(wrongMcp.status, wrongMcp.text).toBe(409);
    expect(await w.events(sequence), 'no refused request wrote').toEqual([]);
    granted(await w.share(w.as(k.mgr), payload));

    const rightMcp = await w.shareMcp(token.token, body({ id: page.id }, [person(grantee.email)], 'viewer'), {
      'x-sotai-expected-principal': `user:${k.mgr.id}`,
    });

    expect(rightMcp.isError, rightMcp.text).toBe(false);
  });
});

describe('A27 a credential revoked while the request is queued cannot share', () => {
  it('A27_token_disabled_while_waiting_for_the_authorization_queue_fails_with_no_grant', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Queued');
    const grantee = await w.person('Grantee');
    const token = await w.pat(k.mgr);
    granted(await w.share(w.bearer(token.token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
    await w.share(w.bearer(token.token), body({ id: page.id }, [person(grantee.email)], 'none'));
    const queue = await w.holdQueue();

    try {
      const sequence = await w.logSequence();
      const pending = w.share(w.bearer(token.token), body({ id: page.id }, [person(grantee.email)], 'editor'));
      pending.catch(() => undefined);
      const waiting = await queue.waitFor(1, 8000);
      expect(waiting, 'the request reached the authorization queue and waits there').toBe(true);
      await w.pool.query('UPDATE api_keys SET enabled=false WHERE id=$1', [token.id]);
      await queue.release();
      const wire = await pending;
      expect(wire.status, wire.text).toBeGreaterThanOrEqual(401);
      expect(wire.status, wire.text).toBeLessThan(500);
      expect(hasResults(wire)).toBe(false);
      expect(await w.events(sequence)).toEqual([]);
    } finally {
      await queue.release();
    }

    expect(await roleOf(w, grantee, page.id)).toBe('status 404');
    granted(await w.share(w.bearer((await w.pat(k.mgr)).token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
  });
});

describe('A28 a stale role does not authorise a later request', () => {
  it('A28_removed_manager_narrowed_token_and_revoked_token_each_fail_on_the_next_request', async () => {
    const k = await kit();
    const { w } = k;
    const grantee = await w.person('Grantee');

    const trial = async (
      who: string,
      prepare: (page: { id: string }) => Promise<{ token: string; change: () => Promise<void>; statuses: number[]; page?: { id: string } }>,
    ) => {
      const fresh = await newPage(k, who);
      const prepared = await prepare(fresh);
      const { token, change, statuses } = prepared;
      const page = prepared.page ?? fresh;
      granted(await w.share(w.bearer(token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
      await w.share(w.bearer(token), body({ id: page.id }, [person(grantee.email)], 'none'));
      await change();
      const sequence = await w.logSequence();
      const wire = await w.share(w.bearer(token), body({ id: page.id }, [person(grantee.email)], 'viewer'));
      refused(wire, statuses);
      expect(await w.events(sequence), who).toEqual([]);
    };

    await trial('manager-removed', async (page) => {
      const owner = await w.person('Demoted');
      await w.grant(page.id, 'user', owner.id, 'manager');

      return {
        token: (await w.pat(owner)).token,
        statuses: [403, 404],
        change: async () => {
          expect((await w.http(`/api/nodes/${page.id}/grants/user/${owner.id}`, 'DELETE', undefined, w.as(w.admin))).status).toBe(200);
        },
      };
    });
    await trial('ceiling-lowered', async (page) => {
      const owner = await w.person('Lowered');
      await w.grant(page.id, 'user', owner.id, 'manager');
      const token = await w.boundedToken(owner, 'editor', null);

      return {
        token: token.token,
        statuses: [403, 404],
        change: async () => {
          expect((await w.http(`/api/agents/${token.id}`, 'PATCH', { maximum: 'viewer', scopes: null }, w.as(owner))).status).toBe(200);
        },
      };
    });
    await trial('scope-narrowed', async () => {
      // Scopes are spaces or folders. The token starts scoped to the folder of the target and is then moved to another folder.
      const owner = await w.person('Narrowed');
      const first = `scopea${w.unique('')}`;
      const second = `scopeb${w.unique('')}`;
      const inside = await w.page(w.admin, k.space, first, 'Inside');
      await w.page(w.admin, k.space, second, 'Elsewhere');
      const folderA = (await nodeAt(w, k.space, first))!;
      const folderB = (await nodeAt(w, k.space, second))!;
      await w.grant(folderA.id, 'user', owner.id, 'manager');
      await w.grant(folderB.id, 'user', owner.id, 'manager');
      const token = await w.boundedToken(owner, 'editor', [folderA.id]);

      return {
        token: token.token,
        page: inside,
        statuses: [403, 404],
        change: async () => {
          expect((await w.http(`/api/agents/${token.id}`, 'PATCH', { maximum: 'editor', scopes: [folderB.id] }, w.as(owner))).status).toBe(200);
        },
      };
    });
    await trial('token-revoked', async (page) => {
      const owner = await w.person('Revoker');
      await w.grant(page.id, 'user', owner.id, 'manager');
      const token = await w.pat(owner);

      return {
        token: token.token,
        statuses: [401],
        change: async () => {
          await w.revokeToken(owner, token);
        },
      };
    });
  });
});

describe('A29 the endpoint does not change which credentials REST accepts', () => {
  it('A29_cookie_and_token_work_on_rest_while_an_oauth_token_or_run_grant_does_not', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Credentials');
    const grantee = await w.person('Grantee');
    const payload = body({ id: page.id }, [person(grantee.email)], 'viewer');
    granted(await w.share(w.as(k.mgr), payload));
    granted(await w.share(w.bearer((await w.pat(k.mgr)).token), body({ id: page.id }, [person(grantee.email)], 'commenter')));
    const oauth = await w.oauthToken(k.mgr);
    const sequence = await w.logSequence();
    expect((await w.share(w.bearer(oauth), payload)).status, 'MCP OAuth token on REST').toBe(401);
    expect((await w.share(w.bearer('eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJydW4iOiJ4In0.c2ln'), payload)).status, 'run grant on REST').toBe(401);
    expect(await w.events(sequence)).toEqual([]);
    const tools = await (await w.mcpClient(oauth)).listTools();
    expect(
      tools.tools.map((t) => t.name),
      'MCP keeps accepting its OAuth token and offers the tool',
    ).toContain('sotai_share_node');
    expect(
      (await w.rawMcp({ Authorization: 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJydW4iOiJ4In0.c2ln' }, 'sotai_share_node', payload)).status,
      'an invalid run grant on MCP',
    ).toBe(401);
  });
});
