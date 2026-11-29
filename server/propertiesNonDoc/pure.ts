import { describe, expect, it } from "vitest";
import { carryFrontmatterKeys } from "../frontmatter.js";
import { editSidecarText, parseSidecar, sidecarRelPath } from "../propsSidecar.js";


export function registerPure(): void {


describe('carryFrontmatterKeys (pure)', () => {
  const keepOwn = (key: string) => !['sotai', 'id', 'columns'].includes(key);

  it('carries the own keys of the old block byte for byte, after the rebuilt ones', () => {
    const prev = "---\nsotai: table\ndue: 2024-05-01   # deadline\nid: T1\ntags:\n  - a\n  - b\ncolumns: []\n---\nBody\n";
    const next = '---\nsotai: table\nid: T1\ncolumns:\n  - id: x\n---\nBody 2\n';
    expect(carryFrontmatterKeys(next, prev, keepOwn)).toBe(
      '---\nsotai: table\nid: T1\ncolumns:\n  - id: x\ndue: 2024-05-01   # deadline\ntags:\n  - a\n  - b\n---\nBody 2\n',
    );
  });

  it('leaves the text alone when there is nothing to carry, and the rebuilt value wins over the old one', () => {
    const next = '---\nsotai: table\nid: T1\n---\nB\n';
    expect(carryFrontmatterKeys(next, undefined, keepOwn)).toBe(next);
    expect(carryFrontmatterKeys(next, '---\nsotai: table\nid: T0\n---\nB\n', keepOwn)).toBe(next);
    expect(carryFrontmatterKeys('---\nsotai: table\nowner: new\n---\nB\n', '---\nowner: old\n---\nB\n', keepOwn)).toBe('---\nsotai: table\nowner: new\n---\nB\n');
  });
});


describe('property sidecar text (pure)', () => {


  it('parses a mapping; a list, a scalar or a second document is unparseable', () => {
    expect(parseSidecar(null)).toEqual({ data: {}, parseable: true });
    expect(parseSidecar('owner: ann\ntags: [a]\n').data).toEqual({ owner: 'ann', tags: ['a'] });
    expect(parseSidecar('- a\n- b\n').parseable).toBe(false);
    expect(parseSidecar('just text\n').parseable).toBe(false);
    expect(parseSidecar('a: 1\n---\nb: 2\n').parseable).toBe(false);
  });

  it('edits in place keeping comments; empty when the last key goes', () => {
    const text = '# about this file\nowner: ann   # who\nstatus: draft\n';
    expect(editSidecarText(text, new Map([['status', { set: 'final' }]]))).toBe('# about this file\nowner: ann   # who\nstatus: final\n');
    expect(editSidecarText(null, new Map([['owner', { set: 'bob' }]]))).toBe('owner: bob\n');
    expect(editSidecarText('owner: bob\n', new Map([['owner', { remove: true }]]))).toBe('');
  });
});
}
