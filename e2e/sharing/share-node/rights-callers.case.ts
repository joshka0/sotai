// Rights, part 1 (A14-A18): authentication, scope, cookie roles, unreadable and unauthorised targets.
import { describe, expect, it } from 'vitest';
import { body, hasResults, kit, named, newPage, person, roleOf } from './fixture.ts';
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

describe('A14 no caller shares without authentication', () => {
  it('A14_anonymous_rest_and_unauthenticated_mcp_calls_fail_and_a_cookie_does_not_authenticate_mcp', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Auth');
    const grantee = await w.person('Grantee');
    const payload = body({ id: page.id }, [person(grantee.email)], 'viewer');
    granted(await w.share(w.as(k.mgr), payload));
    const sequence = await w.logSequence();
    expect((await w.share({}, payload)).status, 'anonymous REST').toBe(401);
    expect((await w.share({ token: 'sotai_pat_not-a-real-token' }, payload)).status, 'invalid bearer on REST').toBe(401);
    expect((await w.rawMcp({}, 'sotai_share_node', payload)).status, 'unauthenticated MCP').toBe(401);
    expect(
      (await w.rawMcp({ Cookie: k.mgr.cookie, 'x-sotai-expected-principal': `user:${k.mgr.id}` }, 'sotai_share_node', payload)).status,
      'a cookie alone on MCP',
    ).toBe(401);
    expect((await w.rawMcp({ Authorization: 'Bearer sotai_pat_not-a-real-token' }, 'sotai_share_node', payload)).status, 'invalid bearer on MCP').toBe(401);
    expect(await w.events(sequence)).toEqual([]);
  });
});

describe('A15 a read-only token cannot change access', () => {
  it('A15_rest_and_mcp_reject_share_without_write_scope_before_resolving_anybody', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Scope');
    const grantee = await w.person('Scoped');
    const reader = await w.pat(k.mgr, ['read']);
    const writer = await w.pat(k.mgr, ['read', 'write']);
    granted(await w.share(w.bearer(writer.token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
    expect((await w.shareMcp(writer.token, body({ id: page.id }, [person(grantee.email)], 'viewer'))).isError, 'control: a write token works on MCP').toBe(
      false,
    );
    const sequence = await w.logSequence();
    const ghost = person(`ghost.${w.unique('')}@example.com`);
    const known = await w.share(w.bearer(reader.token), body({ id: page.id }, [person(grantee.email)], 'none'));
    const unknown = await w.share(w.bearer(reader.token), body({ id: page.id }, [ghost], 'none'));
    refused(known);
    refused(unknown);
    expect(known.text, 'known and unknown people are refused alike').toBe(unknown.text);
    const viaMcp = await w.shareMcp(reader.token, body({ id: page.id }, [person(grantee.email)], 'none'));
    expect(viaMcp.isError, viaMcp.text).toBe(true);
    expect(viaMcp.structured?.results).toBeUndefined();
    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, page.id), 'the grant of the control is still there').toBe('viewer');
  });
});

describe('A16 Share does not let a cookie editor grant a named role', () => {
  it('A16_viewers_commenters_and_editors_cannot_grant_or_revoke_and_a_manager_can', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Cookie');
    const grantee = await w.person('Named');
    const ghost = person(`ghost.${w.unique('')}@example.com`);
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(grantee.email)], 'viewer')));
    // Members are fixture grants: create them all before the log point, so the log point sees only the requests under test.
    const members = new Map<string, Awaited<ReturnType<typeof w.member>>>();

    for (const role of ['viewer', 'commenter', 'editor'] as const) members.set(role, await w.member(k.space, role));
    const editor = await w.member(k.space, 'editor', 'editor2');
    const sequence = await w.logSequence();

    for (const [role, member] of members) {
      for (const [label, selector, newRole] of [
        ['known grant', person(grantee.email), 'editor'],
        ['known revoke', person(grantee.email), 'none'],
        ['unknown grant', ghost, 'editor'],
      ] as const) {
        const wire = await w.share(w.as(member), body({ id: page.id }, [selector], newRole));
        expect(wire.status, `${role} ${label}: ${wire.text}`).toBe(403);
        expect(hasResults(wire), `${role} ${label}`).toBe(false);
      }
    }

    expect((await w.http(`/api/nodes/${page.id}/share-links`, 'POST', {}, w.as(editor))).status, 'the editor does hold Share (a share link)').toBe(201);
    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, page.id)).toBe('viewer');
    const revoke = await w.share(w.as(k.mgr), body({ id: page.id }, [person(grantee.email)], 'none'));
    expect(revoke.body.results).toEqual([{ person: { email: grantee.email }, status: 'revoked' }]);
  });
});

describe('A17 an unreadable target reveals neither people nor existence', () => {
  it('A17_missing_and_unreadable_targets_give_the_same_not_found_for_known_and_unknown_people', async () => {
    const k = await kit();
    const { w } = k;
    const open = await newPage(k, 'Readable');
    const hidden = await newPage(k, 'Hidden');
    await w.restrict(hidden.id);
    const editor = await w.member(k.space, 'editor');
    const outsider = await w.person('Outsider');
    const known = await w.person('Known');
    granted(await w.share(w.as(k.mgr), body({ id: open.id }, [person(known.email)], 'viewer')));
    expect(await roleOf(w, editor, hidden.id), 'fixture: the restricted page is unreadable to the editor').toBe('status 404');
    const sequence = await w.logSequence();
    const ghost = person(`ghost.${w.unique('')}@example.com`);
    const missingId = '01M70ZZZZZZZZZZZZZZZZZZZZZ';

    const probes: Array<[string, Person, any]> = [
      ['missing id', editor, { id: missingId }],
      ['restricted page by id', editor, { id: hidden.id }],
      ['restricted page by path', editor, { space: k.space, path: hidden.path }],
      ['missing path', editor, { space: k.space, path: 'no-such-page.md' }],
      ['readable page of a space the caller cannot see', outsider, { space: k.space, path: open.path }],
      ['id of a space the caller cannot see', outsider, { id: open.id }],
    ];

    const answers = new Map<string, string>();

    for (const [label, caller, node] of probes) {
      for (const selector of [person(known.email), ghost]) {
        const wire = await w.share(w.as(caller), body(node, [selector], 'viewer'));
        expect(wire.status, `${label}: ${wire.text}`).toBe(404);
        expect(hasResults(wire), label).toBe(false);
        answers.set(`${label}/${JSON.stringify(selector)}`, wire.text.replaceAll(hidden.id, '<id>').replaceAll(open.id, '<id>').replaceAll(missingId, '<id>'));
      }
    }

    expect(new Set(answers.values()).size, `one answer for every probe: ${JSON.stringify([...new Set(answers.values())])}`).toBe(1);
    expect(await w.events(sequence)).toEqual([]);
  });
});

describe('A18 a readable target without authority permits no account discovery', () => {
  it('A18_known_and_unknown_people_get_the_same_request_level_forbidden', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Viewable');
    const viewer = await w.member(k.space, 'viewer');
    const known = await w.person('Known');
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(known.email)], 'viewer')));
    expect(await roleOf(w, viewer, page.id)).toBe('viewer');
    const sequence = await w.logSequence();
    const a = await w.share(w.as(viewer), body({ id: page.id }, [person(known.email)], 'editor'));
    const b = await w.share(w.as(viewer), body({ id: page.id }, [person(`ghost.${w.unique('')}@example.com`)], 'editor'));
    const c = await w.share(w.as(viewer), body({ id: page.id }, [named(known.username), named('nobody-here')], 'none'));

    for (const wire of [a, b, c]) {
      expect(wire.status, wire.text).toBe(403);
      expect(hasResults(wire)).toBe(false);
    }

    expect(b.text).toBe(a.text);
    expect(c.text).toBe(a.text);
    expect(await w.events(sequence)).toEqual([]);
  });
});
