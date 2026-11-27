import { describe, expect, it } from 'vitest';
import { guestEntries, guestSpaceSlugs } from './guestSpaces.pure.js';

const node = (id: string, type: string, space: string | null, path: string, deleted = false) => ({ id, type, space, path, deleted });

describe('guestSpaceSlugs', () => {
  it('lists a live space once for its readable folders and pages, and never for .agent, deleted or unreadable nodes', () => {
    const nodes = [
      node('open', 'space', null, ''), node('rules', 'space', null, ''), node('gone', 'space', null, '', true), node('closed', 'space', null, ''),
      node('f1', 'folder', 'open', 'a/b/shared'), node('p1', 'page', 'open', 'a/b/shared/note.md'),
      node('p2', 'page', 'rules', '.agent/rules.md'), node('f2', 'folder', 'rules', '.agent'),
      node('p3', 'page', 'gone', 'note.md'), node('p4', 'page', 'open', 'old.md', true), node('p5', 'page', 'closed', 'secret.md'),
    ];

    expect(guestSpaceSlugs(nodes, new Set(['f1', 'p1', 'p2', 'f2', 'p3', 'p4']))).toEqual(['open']);
    expect(guestSpaceSlugs(nodes, new Set())).toEqual([]);
  });
});

describe('guestEntries', () => {
  it('keeps tree order, maps kernel roles, and allows create only on a folder the kernel allows', () => {
    const top = [
      { id: 'f1', kind: 'folder', path: 'a/b/shared', title: 'Shared' },
      { id: 'p1', kind: 'doc', path: 'notes.md', title: 'Notes' },
      { id: 'f2', kind: 'folder', path: 'reports', title: 'Reports' },
      { id: 'gone', kind: 'folder', path: 'gone', title: 'Gone' },
    ];

    const roles: Record<string, number> = { f1: 3, p1: 4, f2: 2, gone: 0 };
    expect(guestEntries(top, id => roles[id] ?? 0, id => id !== 'f2')).toEqual([
      { id: 'f1', kind: 'folder', path: 'a/b/shared', title: 'Shared', role: 'editor', canCreate: true },
      { id: 'p1', kind: 'page', path: 'notes.md', title: 'Notes', role: 'manager', canCreate: false },
      { id: 'f2', kind: 'folder', path: 'reports', title: 'Reports', role: 'commenter', canCreate: false },
    ]);
  });
});
