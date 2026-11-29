// @vitest-environment jsdom
// Guest view (ADR 0038, guest UX B2 to B5): the sidebar keeps a guest's entries and opens New page only in their folder.
import { expect as sceneExpect, given, role, selector } from 'foldkit/scene';
import { beforeAll, describe, expect, it } from 'vitest';
import { run, shows, start, text, useEnglish } from './dialogs.steps';
import { Message } from './message';
import { guestEntryMap } from './selectors';

beforeAll(useEnglish);

const shared = { id: 'f-shared', kind: 'folder', path: 'team/shared', title: 'Shared', role: 'editor', canCreate: true } as const;

const notes = { id: 'p-notes', kind: 'page', path: 'notes.md', title: 'Notes', role: 'viewer', canCreate: false } as const;

const got = (space: string) => Message.GotMyAccess({ space, entries: [shared, notes] });

describe('a guest in the sidebar', () => {
  it('keeps the entries of the current space only, and a member gets none of them', () => {
    const guest = run(start({ memberships: { one: 'guest' } }), got('other'), got('one')).model;
    expect([...guestEntryMap(guest).values()]).toEqual([shared, notes]);
    expect(run(start({ memberships: { one: 'guest' } }), got('other')).model.guestEntries).toBeNull();
    expect(guestEntryMap(run(start(), got('one')).model).size).toBe(0);
  });

  it('opens New page in the folder with no location to pick and no task board', () => {
    const opened = run(start({ memberships: { one: 'guest' } }), got('one'), Message.OpenedNewPage({ path: shared.path }), Message.ToggledPageFold()).model;
    expect(opened.dialog).toMatchObject({ _tag: 'CreatePage', path: shared.path });
    shows(given(opened),
      sceneExpect(role('radio', { name: 'Whiteboard' })).toExist(),
      sceneExpect(role('radio', { name: 'Task board' })).toBeAbsent(),
      sceneExpect(selector('#sidebar-create-place')).toBeAbsent());
    const member = run(start(), Message.OpenedNewPage({ path: shared.path }), Message.ToggledPageFold()).model;
    shows(given(member), sceneExpect(role('radio', { name: 'Task board' })).toExist(), sceneExpect(selector('#sidebar-create-place')).toExist());
    expect(text('guestAccess.newPageIn', { folder: 'Shared' })).toBe('New page in Shared');
  });
});
