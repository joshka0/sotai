/**
 * The architecture diagram checker (shared/archDiagram.pure.ts), structure checks: groups, edges, limits, and that one
 * call reports every problem.
 */
import { describe, expect, it } from 'vitest';
import { ARCH_LIMITS, checkArchDiagram } from './archDiagram.pure';
import { errorsOf, node, pathsOf, withNodes } from './archDiagram.fixtures';

describe('checkArchDiagram: structure', () => {
  describe('groups', () => {
    const group = (id: string, parent?: string) => ({ id, label: `Group ${id}`, ...(parent === undefined ? {} : { parent }) });

    it('rejects an unknown parent', () => {
      expect(pathsOf(withNodes([node('a')], { groups: [group('g', 'nope')] }))).toEqual(['groups[0].parent']);
    });

    it('rejects a group that is its own parent', () => {
      expect(errorsOf(withNodes([node('a')], { groups: [group('g', 'g')] })).map((e) => e.at)).toContain('groups[0].parent');
    });

    it('rejects a parent cycle and does not loop forever', () => {
      const at = pathsOf(withNodes([node('a')], { groups: [group('a1', 'b1'), group('b1', 'a1')] }));
      expect(at).toEqual(expect.arrayContaining(['groups[0].parent', 'groups[1].parent']));
    });

    it('allows nesting three deep and rejects four', () => {
      const three = [group('g1'), group('g2', 'g1'), group('g3', 'g2')];
      expect(checkArchDiagram(withNodes([node('a')], { groups: three })).ok).toBe(true);
      expect(pathsOf(withNodes([node('a')], { groups: [...three, group('g4', 'g3')] }))).toEqual(['groups[3].parent']);
    });

    it('accepts a child listed before its parent', () => {
      const result = checkArchDiagram(withNodes([node('a')], { groups: [group('inner', 'outer'), group('outer')] }));
      expect(result.ok).toBe(true);
    });

    it('rejects a node whose group is unknown, or is a node id', () => {
      expect(pathsOf(withNodes([node('a', { group: 'nope' })]))).toEqual(['nodes[0].group']);
      expect(pathsOf(withNodes([node('a'), node('b', { group: 'a' })]))).toEqual(['nodes[1].group']);
      expect(pathsOf(withNodes([node('a', { group: 7 })]))).toEqual(['nodes[0].group']);
    });
  });

  describe('edges', () => {
    const two = [node('a'), node('b')];

    it('rejects an unknown from or to', () => {
      expect(pathsOf(withNodes(two, { edges: [{ from: 'a', to: 'zzz' }, { from: 'zzz', to: 'b' }] }))).toEqual(['edges[0].to', 'edges[1].from']);
    });

    it('rejects an edge that names a group', () => {
      const groups = [{ id: 'g', label: 'Tier' }];
      expect(pathsOf(withNodes(two, { groups, edges: [{ from: 'a', to: 'g' }] }))).toEqual(['edges[0].to']);
    });

    it('rejects an edge from a node to itself', () => {
      expect(pathsOf(withNodes(two, { edges: [{ from: 'a', to: 'a' }] }))).toEqual(['edges[0]']);
    });

    it.each(['l', 'X', '', 'left', 3])('rejects the side %j', (side) => {
      expect(pathsOf(withNodes(two, { edges: [{ from: 'a', to: 'b', fromSide: side, toSide: side }] }))).toEqual(['edges[0].fromSide', 'edges[0].toSide']);
    });

    it.each(['yes', 1, null])('rejects arrow %j', (arrow) => {
      expect(pathsOf(withNodes(two, { edges: [{ from: 'a', to: 'b', arrow }] }))).toEqual(['edges[0].arrow']);
    });
  });

  describe('limits', () => {
    const many = (count: number) => Array.from({ length: count }, (_, n) => node(`n${n}`));

    it('accepts exactly 60 nodes, 120 edges and 12 groups', () => {
      const edges = Array.from({ length: ARCH_LIMITS.edges }, (_, n) => ({ from: `n${n % 60}`, to: `n${(n + 1) % 60}` }));
      const groups = Array.from({ length: ARCH_LIMITS.groups }, (_, n) => ({ id: `g${n}`, label: `Tier ${n}` }));
      expect(checkArchDiagram({ nodes: many(ARCH_LIMITS.nodes), edges, groups }).ok).toBe(true);
    });

    it('gives one error for 61 nodes', () => {
      expect(errorsOf(withNodes(many(ARCH_LIMITS.nodes + 1)))).toEqual([{ at: 'nodes', message: expect.stringContaining('limit') }]);
    });

    it('gives one error for 121 edges', () => {
      const edges = Array.from({ length: ARCH_LIMITS.edges + 1 }, () => ({ from: 'n0', to: 'n1' }));
      expect(errorsOf(withNodes(many(2), { edges }))).toEqual([{ at: 'edges', message: expect.stringContaining('limit') }]);
    });

    it('gives one error for 13 groups', () => {
      const groups = Array.from({ length: ARCH_LIMITS.groups + 1 }, (_, n) => ({ id: `g${n}`, label: `Tier ${n}` }));
      expect(errorsOf(withNodes(many(1), { groups }))).toEqual([{ at: 'groups', message: expect.stringContaining('limit') }]);
    });
  });

  it('collects every error in one call', () => {
    const errors = errorsOf({
      groups: [{ id: 'in', label: '' }],
      nodes: [node('a', { icon: 'unicorn' }), node('a', { source: '/abs' }), 5],
      edges: [{ from: 'a', to: 'ghost', fromSide: 'Q' }],
    });

    expect(errors.map((e) => e.at)).toEqual(expect.arrayContaining(['groups[0].id', 'groups[0].label', 'nodes[0].icon', 'nodes[1].id', 'nodes[1].source', 'nodes[2]', 'edges[0].to', 'edges[0].fromSide']));

    for (const e of errors) expect(e.message.length).toBeGreaterThan(0);
  });
});
