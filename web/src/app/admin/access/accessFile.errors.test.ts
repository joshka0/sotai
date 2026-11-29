import { describe, expect, it } from 'vitest';
import type { AccessMatrix } from '@shared/accessBatch';
import { planAccessFile } from './accessFile';

/** The matrix has grants, so a file that wrongly applied would produce changes. */
const m: AccessMatrix = {
  groups: [
    { id: 'g-devops', name: 'AWS-SSO-devops' },
    { id: 'g-sales', name: 'AWS-SSO-sales' },
    { id: 'g-twin-a', name: 'Twins' },
    { id: 'g-twin-b', name: 'Twins' },
  ],
  spaces: [
    { id: 'devops', name: 'DevOps', kind: 'team', grants: [{ type: 'group', id: 'g-sales', role: 'viewer' }] },
    { id: 'products', name: 'Products', kind: 'team', grants: [] },
  ],
};

const GOOD = 'devops:\n    editor: [AWS-SSO-devops]\n';

/** Each file has exactly one fault. Apply must stay off: no changes come back with the errors. */
const faults: [string, string, RegExp][] = [
  ['text that is not YAML', 'spaces: [unclosed\n  devops: {', /YAML/i],
  ['a top level that is a list', '- spaces\n- devops\n', /spaces/],
  ['a top level that is plain text', 'just some words', /spaces/],
  ['a top level without spaces', 'groups:\n  devops:\n    editor: [AWS-SSO-devops]\n', /spaces/],
  ['a top level with a second key', `spaces:\n  ${GOOD}owner: josh\n`, /spaces/],
  ['an empty file', '', /spaces/],
  ['a space id that is not in the matrix', 'spaces:\n  finance:\n    editor: [AWS-SSO-devops]\n', /spaces\.finance/],
  ['a role name outside the four roles', 'spaces:\n  devops:\n    owner: [AWS-SSO-devops]\n', /spaces\.devops\.owner/],
  ['a role name in the wrong case', 'spaces:\n  devops:\n    Editor: [AWS-SSO-devops]\n', /spaces\.devops\.Editor/],
  ['a role value that is one string', 'spaces:\n  devops:\n    editor: AWS-SSO-devops\n', /spaces\.devops\.editor/],
  ['a role value that is empty', 'spaces:\n  devops:\n    editor:\n', /spaces\.devops\.editor/],
  ['a role list with a number', 'spaces:\n  devops:\n    editor: [AWS-SSO-devops, 7]\n', /spaces\.devops\.editor/],
  ['a role value that is a map', 'spaces:\n  devops:\n    editor: {name: AWS-SSO-devops}\n', /spaces\.devops\.editor/],
  ['a space value that is a list', 'spaces:\n  devops: [AWS-SSO-devops]\n', /spaces\.devops/],
  ['a group name that is not in the matrix', 'spaces:\n  devops:\n    editor: [AWS-SSO-finance]\n', /AWS-SSO-finance/],
  ['a group name in the wrong case', 'spaces:\n  devops:\n    editor: [aws-sso-devops]\n', /aws-sso-devops/],
  ['a group name that two groups have', 'spaces:\n  devops:\n    editor: [Twins]\n', /Twins/],
  ['one group under two roles of one space', 'spaces:\n  devops:\n    editor: [AWS-SSO-devops]\n    viewer: [AWS-SSO-devops]\n', /AWS-SSO-devops.*editor.*viewer|AWS-SSO-devops.*viewer.*editor/],
];

describe('planAccessFile: errors', () => {
  it.each(faults)('F5: reports %s and plans no change', (_what, text, mention) => {
    const plan = planAccessFile(text, m);
    expect(plan.errors.length).toBeGreaterThan(0);
    expect(plan.errors.join('\n')).toMatch(mention);
    expect(plan.changes).toEqual([]);
  });

  it('F5: one error holds back the valid parts of the same file', () => {
    const text = 'spaces:\n  devops:\n    editor: [AWS-SSO-devops]\n  finance:\n    viewer: [AWS-SSO-sales]\n';
    const plan = planAccessFile(text, m);
    expect(plan.errors.join('\n')).toMatch(/spaces\.finance/);
    expect(plan.changes).toEqual([]);
  });

  it('F5: reports every error of the file, not only the first', () => {
    const text = 'spaces:\n  finance:\n    editor: [AWS-SSO-devops]\n  devops:\n    owner: [AWS-SSO-devops]\n    viewer: [AWS-SSO-nobody]\n';
    const joined = planAccessFile(text, m).errors.join('\n');
    expect(joined).toMatch(/spaces\.finance/);
    expect(joined).toMatch(/spaces\.devops\.owner/);
    expect(joined).toMatch(/AWS-SSO-nobody/);
  });

  it('F6: a group name that differs only in case matches no group and no change names a group', () => {
    const plan = planAccessFile('spaces:\n  devops:\n    editor: [Aws-Sso-Devops]\n', m);
    expect(plan.errors.length).toBe(1);
    expect(plan.changes).toEqual([]);
  });

  it('F6: an ambiguous name is refused even when only one of the groups holds a grant', () => {
    const withGrant: AccessMatrix = { ...m, spaces: [{ id: 'devops', name: 'DevOps', kind: 'team', grants: [{ type: 'group', id: 'g-twin-a', role: 'editor' }] }] };
    const plan = planAccessFile('spaces:\n  devops:\n    editor: [Twins]\n', withGrant);
    expect(plan.errors.join('\n')).toMatch(/Twins/);
    expect(plan.changes).toEqual([]);
  });
});
