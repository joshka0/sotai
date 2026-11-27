// Inputs, part 2 (A05-A08): how a person selector and a batch are matched and validated.
import { describe, expect, it } from 'vitest';
import { body, directGrantFacts, directUserGrants, kit, named, newPage, nodeAt, person, roleOf, ROLE_NUMBER, hasResults } from './fixture.ts';

const NO_SUCH_USER = 'no such user';

describe('A05 email matching is exact and case-insensitive', () => {
  it('A05_email_selector_finds_the_same_account_in_any_case_and_never_by_pattern', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Email');
    const local = `ann.lee${w.unique('')}`;
    await w.person('Ann Lee', { email: `${local}@example.com` });
    const decoys = [`${local}@example.co`, `${local.slice(4)}@example.com`, `${local.replace('.', '_')}@example.com`, `${local}@example.net`];
    const sequence = await w.logSequence();
    const miss = await w.share(w.as(k.mgr), body({ id: page.id }, decoys.map(person), 'viewer'));
    expect(miss.status, miss.text).toBe(200);
    expect(miss.body.results).toEqual(decoys.map((email) => ({ person: { email }, status: 'error', error: NO_SUCH_USER })));
    expect(await w.events(sequence)).toEqual([]);
    const exact = await w.share(w.as(k.mgr), body({ id: page.id }, [person(`${local.toUpperCase()}@EXAMPLE.COM`)], 'viewer'));
    expect(exact.status, exact.text).toBe(200);
    expect(exact.body.results[0].status).toBe('granted');
    expect(Object.keys(await directUserGrants(w, page.id))).toHaveLength(1);
    const pattern = await w.share(w.as(k.mgr), body({ id: page.id }, [person(`${local}%@example.com`)], 'editor'));
    expect(pattern.status === 400 || pattern.body?.results?.[0]?.error === NO_SUCH_USER, `a pattern character finds nobody: ${pattern.text}`).toBe(true);
    expect(Object.values(await directUserGrants(w, page.id))).toEqual([ROLE_NUMBER.viewer]);
  });
});

describe('A06 username matching is exact and case-sensitive', () => {
  it('A06_username_selector_matches_only_the_stored_username', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Username');
    const handle = `sam.k${w.unique('')}`.toLowerCase();
    const sam = await w.person('Sam Kowalski', { username: handle });
    const sibling = await w.person('Sibling', { username: `other${w.unique('')}`.toLowerCase() });
    // The local part of the sibling's e-mail address is not a username of anybody.
    const emailLocal = sibling.email.split('@')[0];
    const misses = [handle.toUpperCase(), handle.slice(0, -1), 'Sam Kowalski', sam.email, emailLocal, `@${handle}`];
    const control = await w.share(w.as(k.mgr), body({ id: page.id }, [named(handle)], 'viewer'));
    expect(control.status, control.text).toBe(200);
    expect(control.body.results).toEqual([{ person: { username: handle }, status: 'granted' }]);
    const sequence = await w.logSequence();
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, misses.map(named), 'commenter'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body.results).toEqual(misses.map((username) => ({ person: { username }, status: 'error', error: NO_SUCH_USER })));
    expect(await w.events(sequence)).toEqual([]);
    expect(await directUserGrants(w, page.id)).toEqual({ [sam.id]: ROLE_NUMBER.viewer });
  });
});

describe('A07 selectors are not coerced', () => {
  it('A07_blank_padded_id_both_and_malformed_selectors_are_rejected', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Selectors');
    const grantee = await w.person('Selected');
    const control = await w.share(w.as(k.mgr), body({ id: page.id }, [person(grantee.email), named(grantee.username)], 'viewer'));
    expect(control.status, control.text).toBe(200);
    const sequence = await w.logSequence();

    const bad: Array<[string, unknown]> = [
      ['blank email', { email: '' }], ['spaces only', { email: '   ' }], ['blank username', { username: '' }],
      ['leading space', { email: ` ${grantee.email}` }], ['trailing space', { email: `${grantee.email} ` }],
      ['padded username', { username: ` ${grantee.username} ` }], ['newline', { email: `${grantee.email}\n` }],
      ['user id', { userId: grantee.id }], ['id key', { id: grantee.id }], ['neither', {}],
      ['both', { email: grantee.email, username: grantee.username }],
      ['not an address', { email: 'not-an-address' }], ['no domain dot', { email: 'someone@host' }], ['two at signs', { email: 'a@b@example.com' }],
      ['non-string email', { email: 42 }], ['null username', { username: null }],
    ];

    for (const [label, entry] of bad) {
      const wire = await w.share(w.as(k.mgr), body({ id: page.id }, [entry], 'viewer'));
      expect(wire.status, `${label}: ${wire.text}`).toBe(400);
      expect(hasResults(wire), label).toBe(false);
    }

    expect(await w.events(sequence)).toEqual([]);
  });
});

describe('A08 the whole batch is validated before any write', () => {
  it('A08_invalid_batches_write_nothing_and_a_batch_of_100_is_accepted', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Batch');
    const known = await w.person('Known');
    const unknown = (n: number) => person(`nobody${n}.${w.unique('')}@example.com`);
    const sequence = await w.logSequence();

    const bad: Array<[string, unknown]> = [
      ['empty list', body({ id: page.id }, [], 'viewer')],
      ['101 people', body({ id: page.id }, [person(known.email), ...Array.from({ length: 100 }, (_, n) => unknown(n))], 'viewer')],
      ['invalid last entry after a known one', body({ id: page.id }, [person(known.email), {}], 'viewer')],
      ['extra selector field', body({ id: page.id }, [{ email: known.email, displayName: 'Known' }], 'viewer')],
      ['people is not a list', { node: { id: page.id }, people: person(known.email), role: 'viewer' }],
      ['unknown role', body({ id: page.id }, [person(known.email)], 'owner')],
      ['admin role', body({ id: page.id }, [person(known.email)], 'admin')],
      ['upper-case role', body({ id: page.id }, [person(known.email)], 'Viewer')],
      ['missing role', { node: { id: page.id }, people: [person(known.email)] }],
      ['extra top-level field', { ...body({ id: page.id }, [person(known.email)], 'viewer'), notify: true }],
    ];

    for (const [label, payload] of bad) {
      const wire = await w.share(w.as(k.mgr), payload);
      expect(wire.status, `${label}: ${wire.text}`).toBe(400);
    }

    expect(await w.events(sequence), 'earlier entries were not written').toEqual([]);
    expect(await roleOf(w, known, page.id)).toBe('status 404');
    const hundred = [...Array.from({ length: 99 }, (_, n) => unknown(n)), person(known.email)];
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, hundred, 'viewer'));
    expect(wire.status, wire.text.slice(0, 300)).toBe(200);
    expect(wire.body.results).toHaveLength(100);
    expect(wire.body.results[99]).toEqual({ person: { email: known.email }, status: 'granted' });
    expect(await roleOf(w, known, page.id)).toBe('viewer');
  });
});

