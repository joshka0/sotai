import { describe, expect, it } from 'vitest';
import { arrangeSections, defaultLayout, moveSection, normalizeLayout, showSection, visibleSections } from './layout.pure';

describe('the sidebar layout', () => {
  it('makes any stored value a valid layout, and the page tree always shows', () => {
    expect(normalizeLayout({ order: ['tags', 'tags', 'nope', 'tree'], hidden: ['tree', 'graph', 7], density: 'tiny' })).toEqual({
      version: 1, order: ['tags', 'tree', 'starred', 'agent', 'graph'], hidden: ['graph'], density: 'comfortable',
    });
    expect(normalizeLayout('<script>')).toEqual(defaultLayout());
  });

  it('moves, hides and shows sections, and never hides the tree', () => {
    const moved = moveSection(moveSection(defaultLayout(), 'tags', 'up'), 'tags', 'up');
    expect(moved.order).toEqual(['starred', 'tags', 'tree', 'agent', 'graph']);
    expect(moveSection(moved, 'starred', 'up')).toBe(moved);
    const hidden = showSection(showSection(moved, 'graph', false), 'tree', false);
    expect(visibleSections(hidden)).toEqual(['starred', 'tags', 'tree', 'agent']);
    expect(visibleSections(showSection(hidden, 'graph', true))).toContain('graph');
    expect(arrangeSections(defaultLayout(), ['tags', 'starred']).order).toEqual(['tags', 'starred', 'tree', 'agent', 'graph']);
  });
});
