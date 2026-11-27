// Inputs, part 1 (A01-A04): which node a request names.
import { describe, expect, it } from 'vitest';
import { body, directGrantFacts, directUserGrants, kit, named, newPage, nodeAt, person, roleOf, ROLE_NUMBER, hasResults } from './fixture.ts';

const NO_SUCH_USER = 'no such user';

describe('A01 a node id names exactly that node', () => {
  it('A01_share_by_id_changes_only_the_named_folder_or_page_of_each_kind', async () => {
    const k = await kit(); const { w } = k;
    const folderName = `dir${w.unique('')}`;
    await w.page(w.admin, k.space, folderName, 'Seed');
    const folder = (await nodeAt(w, k.space, folderName))!;
    const doc = await newPage(k, 'Doc');
    const table = w.ok(await w.http('/api/pages', 'POST', { space: k.space, parentPath: '', title: `Table ${w.unique('')}`, kind: 'table' }, w.as(w.admin)), 'table page');
    const base = w.ok(await w.http('/api/pages', 'POST', { space: k.space, parentPath: '', title: `Base ${w.unique('')}`, kind: 'base' }, w.as(w.admin)), 'base page');
    const neighbour = await newPage(k, 'Neighbour');
    const targets = [{ label: 'folder', id: folder.id }, { label: 'doc', id: doc.id }, { label: 'table', id: table.id }, { label: 'base', id: base.id }];
    const neighbourBefore = await directGrantFacts(w, neighbour.id);

    for (const target of targets) {
      const grantee = await w.person('Recipient');
      const wire = await w.share(w.as(k.mgr), body({ id: target.id }, [person(grantee.email)], 'viewer'));
      expect(wire.status, `${target.label}: ${wire.text}`).toBe(200);
      expect(wire.body.nodeId, target.label).toBe(target.id);
      expect(wire.body.results).toEqual([{ person: { email: grantee.email }, status: 'granted' }]);
      expect(await roleOf(w, grantee, target.id), target.label).toBe('viewer');
      expect(Object.keys(await directUserGrants(w, target.id)), target.label).toContain(grantee.id);
      expect(await roleOf(w, grantee, neighbour.id), `${target.label}: neighbour stays closed`).toBe('status 404');
    }

    expect(await directGrantFacts(w, neighbour.id)).toEqual(neighbourBefore);
  });
});

describe('A02 a path names the exact stored path in the named space', () => {
  it('A02_share_by_path_does_not_resolve_across_spaces_by_prefix_or_by_title', async () => {
    const k = await kit(); const { w } = k;
    const stem = `plan${w.unique('')}`;
    const inFirst = await w.page(w.admin, k.space, '', stem);
    const inSecond = await w.page(w.admin, k.otherSpace, '', stem);
    const prefixed = await w.page(w.admin, k.space, '', `${stem} two`);
    await w.grant(k.otherSpace, 'user', k.mgr.id, 'manager');
    const grantee = await w.person('Planner');
    const control = await w.share(w.as(k.mgr), body({ space: k.space, path: inFirst.path }, [person(grantee.email)], 'viewer'));
    expect(control.status, control.text).toBe(200);
    expect(control.body.nodeId).toBe(inFirst.id);
    expect(await roleOf(w, grantee, inFirst.id)).toBe('viewer');
    expect(await roleOf(w, grantee, inSecond.id), 'the equal path in the other space').toBe('status 404');
    expect(await roleOf(w, grantee, prefixed.id), 'a path that only starts the same').toBe('status 404');
    const other = await w.person('Other');

    for (const path of [inFirst.path.slice(0, -3), stem.slice(0, 6), stem, `${stem} two`.replace(/ /g, '-')]) {
      const wire = await w.share(w.as(k.mgr), body({ space: k.space, path }, [person(other.email)], 'viewer'));
      expect(wire.status, `${path}: ${wire.text}`).toBe(404);
      expect(hasResults(wire)).toBe(false);
    }

    expect(await roleOf(w, other, inFirst.id)).toBe('status 404');
    const second = await w.share(w.as(k.mgr), body({ space: k.otherSpace, path: inSecond.path }, [person(other.email)], 'viewer'));
    expect(second.body.nodeId).toBe(inSecond.id);
  });
});

describe('A03 a folder and a page of the same name are separate targets', () => {
  it('A03_share_by_folder_path_grants_the_folder_and_not_the_page_that_shares_its_name', async () => {
    const k = await kit(); const { w } = k;
    const name = `docs${w.unique('')}`;
    await w.page(w.admin, k.space, name, 'Seed');
    const folder = (await nodeAt(w, k.space, name))!;
    const indexPage = await w.page(w.admin, k.space, name, 'Index');
    const folderNote = await w.page(w.admin, k.space, '', name);
    expect(folder.type, 'fixture: the folder exists').toBe('folder');
    expect(folderNote.path).toBe(`${name}.md`);
    const first = await w.person('FolderGrantee');
    const wire = await w.share(w.as(k.mgr), body({ space: k.space, path: name }, [person(first.email)], 'editor'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body.nodeId, 'the folder, not its note page').toBe(folder.id);
    expect(Object.keys(await directUserGrants(w, folder.id))).toContain(first.id);
    expect(Object.keys(await directUserGrants(w, folderNote.id))).not.toContain(first.id);
    expect(Object.keys(await directUserGrants(w, indexPage.id))).not.toContain(first.id);
    const second = await w.person('NoteGrantee');
    const note = await w.share(w.as(k.mgr), body({ space: k.space, path: folderNote.path }, [person(second.email)], 'viewer'));
    expect(note.body.nodeId, 'the page path names the page').toBe(folderNote.id);
    expect(Object.keys(await directUserGrants(w, folder.id))).not.toContain(second.id);
  });
});

describe('A04 a malformed target selects nothing', () => {
  it('A04_malformed_targets_are_rejected_before_any_write', async () => {
    const k = await kit(); const { w } = k;
    const page = await newPage(k, 'Target');
    const grantee = await w.person('Grantee');
    const people = [person(grantee.email)];
    const control = await w.share(w.as(k.mgr), body({ id: page.id }, people, 'viewer'));
    expect(control.status, `control: ${control.text}`).toBe(200);
    const sequence = await w.logSequence();

    const bad: Array<[string, unknown]> = [
      ['missing node', { people, role: 'viewer' }],
      ['null node', { node: null, people, role: 'viewer' }],
      ['empty node', { node: {}, people, role: 'viewer' }],
      ['id and path together', { node: { id: page.id, space: k.space, path: page.path }, people, role: 'viewer' }],
      ['space without path', { node: { space: k.space }, people, role: 'viewer' }],
      ['path without space', { node: { path: page.path }, people, role: 'viewer' }],
      ['blank id', { node: { id: '' }, people, role: 'viewer' }],
      ['empty path', { node: { space: k.space, path: '' }, people, role: 'viewer' }],
      ['absolute path', { node: { space: k.space, path: `/${page.path}` }, people, role: 'viewer' }],
      ['backslash', { node: { space: k.space, path: `dir\\${page.path}` }, people, role: 'viewer' }],
      ['empty segment', { node: { space: k.space, path: `dir//${page.path}` }, people, role: 'viewer' }],
      ['trailing slash', { node: { space: k.space, path: `${page.path}/` }, people, role: 'viewer' }],
      ['dot segment', { node: { space: k.space, path: `./${page.path}` }, people, role: 'viewer' }],
      ['dot segment inside', { node: { space: k.space, path: `dir/./${page.path}` }, people, role: 'viewer' }],
      ['parent segment', { node: { space: k.space, path: `../${page.path}` }, people, role: 'viewer' }],
      ['parent segment inside', { node: { space: k.space, path: `dir/../${page.path}` }, people, role: 'viewer' }],
    ];

    for (const [label, payload] of bad) {
      const wire = await w.share(w.as(k.mgr), payload);
      expect(wire.status, `${label}: ${wire.text}`).toBe(400);
      expect(hasResults(wire), label).toBe(false);
    }

    for (const [label, id] of [['a space id', k.space], ['the instance id', 'instance']] as const) {
      const wire = await w.share(w.as(w.admin), body({ id }, people, 'viewer'));
      expect(wire.status, `${label}: ${wire.text}`).toBeGreaterThanOrEqual(400);
      expect(wire.status, label).toBeLessThan(500);
      expect(hasResults(wire), label).toBe(false);
    }

    expect(await w.events(sequence), 'no malformed request wrote a grant').toEqual([]);
  });
});

