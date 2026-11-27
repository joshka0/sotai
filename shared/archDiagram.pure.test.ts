/**
 * The architecture diagram checker (shared/archDiagram.pure.ts), field checks: an agent fills a candidate and the checker
 * rejects every bad id, label, icon and source with a path. Structure is in archDiagram.structure.pure.test.ts, the
 * Markdown output in archDiagram.output.pure.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { ARCH_LIMITS, checkArchDiagram } from './archDiagram.pure';
import { AZURE_ICONS } from './azureIcons';
import { LOCAL_ICONS } from './localIcons';
import { errorsOf, markdownOf, node, pathsOf, withNodes } from './archDiagram.fixtures';

describe('checkArchDiagram', () => {
  describe('input shape', () => {
    it.each([['null', null], ['a string', 'nodes'], ['an array', [node('a')]], ['a number', 42], ['undefined', undefined]])(
      'rejects %s with one error and does not throw',
      (_label, input) => {
        expect(errorsOf(input)).toHaveLength(1);
      },
    );

    it.each([['missing', {}], ['empty', { nodes: [] }]])('asks for at least one node when nodes is %s and nothing else is wrong', (_label, input) => {
      expect(errorsOf(input)).toEqual([{ at: 'nodes', message: expect.stringContaining('at least one node') }]);
    });

    it('gives one error per item that is not an object', () => {
      expect(pathsOf(withNodes([1, null, 'a']))).toEqual(['nodes[0]', 'nodes[1]', 'nodes[2]']);
      const groups = [{ id: 'g', label: 'G' }, 7];
      expect(pathsOf(withNodes([node('a')], { groups, edges: [[], 'x'] }))).toEqual(['groups[1]', 'edges[0]', 'edges[1]']);
    });
  });

  describe('ids', () => {
    it.each([
      ['empty', ''],
      ['starting with a digit', '1api'],
      ['with a dash', 'orders-api'],
      ['with a space', 'orders api'],
      ['33 characters long', 'a'.repeat(33)],
      ['not a string', 7],
      ['the keyword in', 'in'],
      ['the keyword group', 'group'],
      ['the keyword service', 'service'],
      ['the keyword junction', 'junction'],
      ['a keyword in capitals', 'SERVICE'],
      ['a keyword in mixed case', 'Junction'],
    ])('rejects a node id %s', (_label, id) => {
      expect(pathsOf(withNodes([node('x', { id })]))).toEqual(['nodes[0].id']);
    });

    it('accepts an id of 32 characters and ids with underscores and digits', () => {
      expect(checkArchDiagram(withNodes([node('a'.repeat(32)), node('orders_api_2')])).ok).toBe(true);
    });

    it('rejects a group id that is a keyword or has a dash', () => {
      expect(pathsOf(withNodes([node('a')], { groups: [{ id: 'in', label: 'G' }, { id: 'g-1', label: 'H' }] }))).toEqual(['groups[0].id', 'groups[1].id']);
    });

    it('rejects a duplicate id between two nodes', () => {
      expect(pathsOf(withNodes([node('a'), node('a')]))).toEqual(['nodes[1].id']);
    });

    it('rejects a duplicate id between two groups', () => {
      expect(pathsOf(withNodes([node('a')], { groups: [{ id: 'g', label: 'One' }, { id: 'g', label: 'Two' }] }))).toEqual(['groups[1].id']);
    });

    it('rejects a node that reuses a group id', () => {
      expect(pathsOf(withNodes([node('platform')], { groups: [{ id: 'platform', label: 'Platform' }] }))).toEqual(['nodes[0].id']);
    });
  });

  describe('labels', () => {
    it.each([['empty', ''], ['whitespace only', '   '], ['not a string', 5], ['61 characters long', 'x'.repeat(ARCH_LIMITS.label + 1)]])('rejects a label that is %s', (_label, label) => {
      expect(pathsOf(withNodes([node('a', { label })]))).toEqual(['nodes[0].label']);
    });

    it('accepts a label of exactly 60 characters', () => {
      expect(checkArchDiagram(withNodes([node('a', { label: 'x'.repeat(ARCH_LIMITS.label) })])).ok).toBe(true);
    });

    it.each(['[', ']', '(', ')', '"', '`', '<', '>', '{', '}', '\\', '|', ':', '\n', '\r', '\t', '\u0000', '\u007f'])('rejects a label with %j', (char) => {
      expect(pathsOf(withNodes([node('a', { label: `Orders ${char} API` })]))).toEqual(['nodes[0].label']);
      expect(pathsOf(withNodes([node('a')], { groups: [{ id: 'g', label: `Tier ${char}` }] }))).toEqual(['groups[0].label']);
    });

    it('never lets a label that holds Mermaid syntax reach the output', () => {
      const hostile = 'x]\n    service evil(cloud)[Evil';
      expect(pathsOf(withNodes([node('a', { label: hostile })]))).toEqual(['nodes[0].label']);
    });

    it('accepts plain text with spaces, dots, dashes, ampersands and non-Latin letters', () => {
      expect(markdownOf(withNodes([node('a', { label: 'Orders & Billing - v2.1 Замовлення' })]))).toContain('[Orders & Billing - v2.1 Замовлення]');
    });
  });

  describe('icons', () => {
    it.each([['an unknown name', 'unicorn'], ['a wrong type', 5], ['missing', undefined], ['the prototype name __proto__', '__proto__'], ['constructor', 'constructor'], ['toString', 'toString'],
      ['an azure name that is not in the table', 'azure:no-such-service'], ['an azure prototype name', 'azure:__proto__'], ['an aws prototype name', 'aws:constructor']])(
      'rejects %s',
      (_label, icon) => {
        expect(pathsOf(withNodes([node('a', { icon })]))).toEqual(['nodes[0].icon']);
      },
    );

    it('accepts every generic icon, and a listed azure icon', () => {
      const azure = Object.keys(AZURE_ICONS)[0];
      expect(azure).toBeDefined();
      const icons = ['cloud', 'database', 'queue', azure];
      expect(checkArchDiagram(withNodes(icons.map((icon, n) => node(`n${n}`, { icon })))).ok).toBe(true);
    });

    it('rejects an unknown icon on a group', () => {
      expect(pathsOf(withNodes([node('a')], { groups: [{ id: 'g', label: 'G', icon: 'unicorn' }] }))).toEqual(['groups[0].icon']);
    });

    it('accepts an aws name when this machine has the local set, and rejects an aws name nobody listed', () => {
      const local = Object.keys(LOCAL_ICONS)[0];

      if (local !== undefined) expect(checkArchDiagram(withNodes([node('a', { icon: local })])).ok).toBe(true);
      expect(pathsOf(withNodes([node('a', { icon: 'aws:no-such-service' })]))).toEqual(['nodes[0].icon']);
    });
  });

  describe('sources', () => {
    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['201 characters long', `src/${'a'.repeat(ARCH_LIMITS.source - 3)}`],
      ['an absolute path', '/etc/passwd'],
      ['a path with ..', 'src/../secret.ts'],
      ['a file:// URL', 'file:///etc/passwd'],
      ['an http:// URL', 'http://example.com/a'],
      ['a path with a space', 'src/my file.ts'],
      ['line number 0', 'src/app.ts:0'],
      ['a negative line number', 'src/app.ts:-3'],
      ['a javascript: URL', 'javascript:alert(1)'],
      ['a URL with a space', 'https://example.com/a b'],
      ['not a string', 7],
    ])('rejects a source that is %s', (_label, source) => {
      expect(pathsOf(withNodes([node('a', { source })]))).toEqual(['nodes[0].source']);
    });

    it.each(['a/b.ts', 'a/b.ts:42', 'https://host/path?x=1', 'README.md', 'web/src/@types/x.d.ts:7'])('accepts %s', (source) => {
      expect(checkArchDiagram(withNodes([node('a', { source })])).ok).toBe(true);
    });
  });
});
