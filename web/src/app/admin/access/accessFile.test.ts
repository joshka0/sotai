import { describe, expect, it } from 'vitest';
import type { AccessMatrix } from '@shared/accessBatch';
import { batchOf, planAccessFile } from './accessFile';

type Grant = AccessMatrix['spaces'][number]['grants'][number];

const g = (id: string, role: Grant['role']): Grant => ({ type: 'group', id, role });

const u = (id: string, role: Grant['role']): Grant => ({ type: 'user', id, role });

/** Three spaces; groups devops, monitoring, sales, contractors, two groups both named "Twins", and Everyone. */
function matrix(grants: { devops?: Grant[]; products?: Grant[]; hr?: Grant[] } = {}): AccessMatrix {
  return {
    groups: [
      { id: 'everyone', name: 'Everyone' },
      { id: 'g-devops', name: 'AWS-SSO-devops' },
      { id: 'g-mon', name: 'AWS-SSO-monitoring' },
      { id: 'g-sales', name: 'AWS-SSO-sales' },
      { id: 'g-contractors', name: 'Contractors' },
      { id: 'g-twin-a', name: 'Twins' },
      { id: 'g-twin-b', name: 'Twins' },
    ],
    spaces: [
      { id: 'devops', name: 'DevOps', kind: 'team', grants: grants.devops ?? [] },
      { id: 'products', name: 'Products', kind: 'team', grants: grants.products ?? [] },
      { id: 'hr', name: 'People Ops', kind: 'team', grants: grants.hr ?? [] },
    ],
  };
}

/** What the server does with an accepted batch: set or clear one grant per change. */
function afterBatch(m: AccessMatrix, changes: ReturnType<typeof batchOf>): AccessMatrix {
  return { ...m, spaces: m.spaces.map(s => {
    let grants = s.grants;

    for (const c of changes.filter(c => c.space === s.id)) {
      grants = grants.filter(x => !(x.type === c.subject.type && x.id === c.subject.id));

      if (c.role !== 'none') grants = [...grants, { type: c.subject.type as 'user' | 'group', id: c.subject.id, role: c.role as Grant['role'] }];
    }

    return { ...s, grants };
  }) };
}

const rows = (text: string, m: AccessMatrix) => planAccessFile(text, m).changes.map(c => [c.space, c.groupName, c.from, c.to]);

const FILE = 'spaces:\n  devops:\n    editor: [AWS-SSO-devops, AWS-SSO-monitoring]\n  products:\n    viewer: [AWS-SSO-sales]\n';

describe('planAccessFile: what a valid file changes', () => {
  it('adds the roles the file gives and changes nothing else on a clean matrix', () => {
    const plan = planAccessFile(FILE, matrix());
    expect(plan.errors).toEqual([]);
    expect(rows(FILE, matrix())).toEqual([
      ['devops', 'AWS-SSO-devops', null, 'editor'],
      ['devops', 'AWS-SSO-monitoring', null, 'editor'],
      ['products', 'AWS-SSO-sales', null, 'viewer'],
    ]);
  });

  it('F1: removes a named group from every space the file does not list it under', () => {
    const m = matrix({ products: [g('g-devops', 'viewer')], hr: [g('g-devops', 'manager'), g('g-mon', 'commenter')] });
    expect(rows(FILE, m)).toEqual(expect.arrayContaining([
      ['products', 'AWS-SSO-devops', 'viewer', null],
      ['hr', 'AWS-SSO-devops', 'manager', null],
      ['hr', 'AWS-SSO-monitoring', 'commenter', null],
    ]));
    const removals = batchOf(planAccessFile(FILE, m).changes).filter(c => c.role === 'none');
    expect(removals).toEqual(expect.arrayContaining([
      { space: 'products', subject: { type: 'group', id: 'g-devops' }, role: 'none' },
      { space: 'hr', subject: { type: 'group', id: 'g-devops' }, role: 'none' },
    ]));
  });

  it('F1: a group listed only under an empty role list is not named, so keeps its grants', () => {
    const m = matrix({ hr: [g('g-devops', 'manager')] });
    expect(planAccessFile('spaces:\n  devops:\n    editor: []\n', m)).toEqual({ errors: [], changes: [] });
  });

  it('F2: never touches a group the file does not name, nor any user or agent grant', () => {
    const m = matrix({
      devops: [g('g-contractors', 'manager'), g('everyone', 'viewer'), u('u-ada', 'manager'), u('agent-ci', 'editor'), g('g-devops', 'viewer')],
      hr: [g('g-contractors', 'editor'), u('u-ada', 'viewer'), u('agent-ci', 'viewer')],
    });

    const changes = planAccessFile(FILE, m).changes;
    expect(changes.length).toBeGreaterThan(0);
    const named = new Set(['g-devops', 'g-mon', 'g-sales']);
    expect(changes.every(c => named.has(c.group))).toBe(true);
    expect(batchOf(changes).every(c => c.subject.type === 'group' && named.has(c.subject.id))).toBe(true);
  });

  it('F2: a user grant whose id equals a group id is not that group\'s grant', () => {
    const m = matrix({ devops: [u('g-devops', 'manager')] });
    expect(rows('spaces:\n  devops:\n    editor: [AWS-SSO-devops]\n', m)).toEqual([['devops', 'AWS-SSO-devops', null, 'editor']]);
  });

  it('F3: a grant that already equals the file is not a change', () => {
    const m = matrix({ devops: [g('g-devops', 'editor'), g('g-mon', 'editor')], products: [g('g-sales', 'viewer')] });
    expect(planAccessFile(FILE, m)).toEqual({ errors: [], changes: [] });
  });

  it('F3: planning again right after applying the plan finds nothing to change', () => {
    const m = matrix({ products: [g('g-devops', 'viewer'), g('g-sales', 'manager')], hr: [g('g-mon', 'commenter'), u('u-ada', 'editor')] });
    const first = planAccessFile(FILE, m);
    expect(first.changes.length).toBe(5);
    const applied = afterBatch(m, batchOf(first.changes));
    expect(planAccessFile(FILE, applied)).toEqual({ errors: [], changes: [] });
    expect(applied.spaces.find(s => s.id === 'hr')!.grants).toContainEqual(u('u-ada', 'editor'));
  });

  it('F4: a role change is one change from the old role to the new, and one batch entry with that role', () => {
    const m = matrix({ devops: [g('g-devops', 'viewer'), g('g-mon', 'editor')], products: [g('g-sales', 'viewer')] });
    const plan = planAccessFile(FILE, m);
    expect(plan.changes.map(c => [c.space, c.group, c.from, c.to])).toEqual([['devops', 'g-devops', 'viewer', 'editor']]);
    expect(batchOf(plan.changes)).toEqual([{ space: 'devops', subject: { type: 'group', id: 'g-devops' }, role: 'editor' }]);
  });

  it('F4: a downgrade to a lower role is a change, not a removal', () => {
    const m = matrix({ devops: [g('g-devops', 'manager')] });
    const [change] = planAccessFile('spaces:\n  devops:\n    commenter: [AWS-SSO-devops]\n', m).changes;
    expect(change).toMatchObject({ from: 'manager', to: 'commenter' });
  });

  it('accepts one group under different roles on different spaces, and a name listed twice under one role', () => {
    const text = 'spaces:\n  devops:\n    editor: [AWS-SSO-devops, AWS-SSO-devops]\n  products:\n    viewer: [AWS-SSO-devops]\n';
    expect(planAccessFile(text, matrix()).errors).toEqual([]);
    expect(rows(text, matrix())).toEqual([['devops', 'AWS-SSO-devops', null, 'editor'], ['products', 'AWS-SSO-devops', null, 'viewer']]);
  });

  it('an empty spaces map is valid and changes nothing', () => {
    expect(planAccessFile('spaces: {}\n', matrix({ devops: [g('g-devops', 'editor')] }))).toEqual({ errors: [], changes: [] });
  });
});
