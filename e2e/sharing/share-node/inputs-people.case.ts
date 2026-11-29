// Inputs, part 3 (A09-A13): per-person results, absent identities, order.
import { describe, expect, it } from 'vitest';
import { body, directGrantFacts, directUserGrants, kit, named, newPage, nodeAt, person, roleOf, ROLE_NUMBER, hasResults } from './fixture.ts';

const NO_SUCH_USER = 'no such user';

describe('A09 one missing person does not stop the others', () => {
  it('A09_mixed_list_grants_known_people_and_reports_each_missing_selector_only', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Mixed');
    const first = await w.person('First'); const second = await w.person('Second');
    const missingEmail = `ghost.${w.unique('')}@example.com`; const missingName = `ghost${w.unique('')}`.toLowerCase();
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, [person(first.email), person(missingEmail), named(second.username), named(missingName)], 'commenter'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body).toEqual({
      nodeId: page.id, role: 'commenter',
      results: [
        { person: { email: first.email }, status: 'granted' },
        { person: { email: missingEmail }, status: 'error', error: NO_SUCH_USER },
        { person: { username: second.username }, status: 'granted' },
        { person: { username: missingName }, status: 'error', error: NO_SUCH_USER },
      ],
    });
    expect(await roleOf(w, first, page.id)).toBe('commenter');
    expect(await roleOf(w, second, page.id)).toBe('commenter');
  });
});

describe('A10 absence does not leak a directory', () => {
  it('A10_results_carry_only_the_submitted_selector_and_no_account_data', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Leak');
    const known = await w.person('Quentin Hidden', { username: `quentin${w.unique('')}`.toLowerCase() });
    const nearMiss = `${known.email.split('@')[0].slice(0, -1)}@example.com`;
    const byName = await w.share(w.as(k.mgr), body({ id: page.id }, [person(nearMiss), named(known.username)], 'viewer'));
    expect(byName.status, byName.text).toBe(200);
    expect(Object.keys(byName.body).sort()).toEqual(['nodeId', 'results', 'role']);
    expect(byName.body.results[0]).toEqual({ person: { email: nearMiss }, status: 'error', error: NO_SUCH_USER });
    expect(byName.body.results[1]).toEqual({ person: { username: known.username }, status: 'granted' });

    for (const secret of [known.id, known.email, 'Quentin Hidden']) expect(byName.text, `a username entry must not echo ${secret}`).not.toContain(secret);
    const byEmail = await w.share(w.as(k.mgr), body({ id: page.id }, [person(known.email)], 'viewer'));
    expect(byEmail.body.results).toEqual([{ person: { email: known.email }, status: 'granted' }]);

    for (const secret of [known.id, known.username, 'Quentin Hidden']) expect(byEmail.text, `an email entry must not echo ${secret}`).not.toContain(secret);
    const mcpToken = (await w.pat(k.mgr)).token;
    const viaMcp = await w.shareMcp(mcpToken, body({ id: page.id }, [person(nearMiss), named(known.username)], 'viewer'));
    expect(viaMcp.isError, viaMcp.text).toBe(false);

    for (const secret of [known.id, known.email, 'Quentin Hidden']) expect(viaMcp.text, `MCP output must not carry ${secret}`).not.toContain(secret);

    for (const key of ['suggest', 'matches', 'count', 'users', 'candidates']) expect(JSON.stringify(viaMcp.structured ?? {}), key).not.toContain(`"${key}"`);
  });
});

describe('A11 an identity the kernel does not know is no such user', () => {
  it('A11_never_admitted_removed_system_and_missing_people_all_answer_no_such_user_with_no_command', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Unadmitted');
    const stamp = w.unique('');

    const insert = async (label: string, flags: { system?: boolean }) => {
      const email = `${label}.${stamp}@example.com`; const username = `${label}${stamp}`.toLowerCase();
      await w.pool.query('INSERT INTO users (id, email, name, is_admin, username, is_system) VALUES (gen_random_uuid(), $1, $2, false, $3, $4)', [email, label, username, flags.system === true]);

      return { email, username };
    };

    const neverAdmitted = await insert('neveradmitted', {});
    const system = await insert('systemaccount', { system: true });
    // A removed person keeps an anonymised row; give that row selectors that can be typed.
    const removed = await w.person('Removed', { username: `removed${stamp}`.toLowerCase() });
    expect((await w.http(`/api/users/${removed.id}`, 'DELETE', {}, w.as(w.admin))).status).toBe(204);
    const ghost = { email: `removedrow.${stamp}@example.com`, username: `removedrow${stamp}`.toLowerCase() };
    await w.pool.query('UPDATE users SET email=$2, username=$3 WHERE id=$1', [removed.id, ghost.email, ghost.username]);
    const missing = { email: `missing.${stamp}@example.com`, username: `missing${stamp}`.toLowerCase() };
    const real = await w.person('Realone');
    const probes = [neverAdmitted, ghost, system, missing];
    const people = [...probes.flatMap((p) => [person(p.email), named(p.username)]), person(real.email)];
    const sequence = await w.logSequence();
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, people, 'viewer'));
    expect(wire.status, wire.text).toBe(200);
    const results = wire.body.results as Array<{ status: string; error?: string }>;
    expect(results).toHaveLength(people.length);
    results.slice(0, -1).forEach((r, i) => expect(r, `entry ${i} ${JSON.stringify(people[i])}`).toEqual({ person: people[i], status: 'error', error: NO_SUCH_USER }));
    expect(results.at(-1)).toEqual({ person: person(real.email), status: 'granted' });

    for (const word of ['Invalid', 'NotFound', 'kernel']) expect(wire.text).not.toContain(word);
    const events = await w.events(sequence);
    expect(events, 'only the one real person was granted').toHaveLength(1);
    expect(events[0].command.granteeId).toEqual({ $: 'User', id: real.id });
  });
});

describe('A12 sharing does not enable a disabled account', () => {
  it('A12_disabled_known_human_is_granted_as_the_existing_route_does_and_stays_disabled', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Disabled');
    const twin = await newPage(k, 'DisabledTwin');
    const target = await w.person('Dormant');
    expect((await w.http(`/api/users/${target.id}`, 'PATCH', { disabled: true }, w.as(w.admin))).status).toBe(200);
    const existing = await w.http(`/api/nodes/${twin.id}/grants/user/${target.id}`, 'PUT', { role: 'viewer' }, w.as(k.mgr));
    expect(existing.status, 'the existing route grants a known disabled person').toBe(200);
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, [person(target.email)], 'viewer'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body.results).toEqual([{ person: { email: target.email }, status: 'granted' }]);
    expect(Object.keys(await directUserGrants(w, page.id))).toEqual([target.id]);
    const users = w.ok(await w.http('/api/users', 'GET', undefined, w.as(w.admin)), 'users');
    const row = (users.users ?? users).find((u: { id: string }) => u.id === target.id);
    expect(row.disabled, 'still disabled').toBe(true);
    const signIn = await fetch(new URL('/api/auth/sign-in/email', w.base), { method: 'POST', headers: { Origin: w.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: target.email, password: 'Share-node-local-password-482!' }) });
    expect(signIn.ok, 'a grant does not admit the account to a session').toBe(false);
  });
});

describe('A13 one result per entry, in order, with sequential duplicates', () => {
  it('A13_duplicates_and_aliases_each_get_a_result_in_input_order', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Duplicates');
    const alex = await w.person('Alex'); const bea = await w.person('Bea');
    const entries = [person(alex.email), named(bea.username), named(alex.username), person(alex.email.toUpperCase()), person(bea.email)];
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, entries, 'editor'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body.results).toEqual(entries.map((p) => ({ person: p, status: 'granted' })));
    expect(await directUserGrants(w, page.id)).toEqual({ [alex.id]: ROLE_NUMBER.editor, [bea.id]: ROLE_NUMBER.editor });
    const removal = await w.share(w.as(k.mgr), body({ id: page.id }, [person(alex.email), named(alex.username), person(alex.email)], 'none'));
    expect(removal.status, removal.text).toBe(200);
    expect(removal.body.results).toEqual([person(alex.email), named(alex.username), person(alex.email)].map((p) => ({ person: p, status: 'revoked' })));
    expect(await directUserGrants(w, page.id)).toEqual({ [bea.id]: ROLE_NUMBER.editor });
  });
});
