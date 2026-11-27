/**
 * The architecture diagram checker (shared/archDiagram.pure.ts), output: the Mermaid text comes from fixed templates,
 * extra keys never reach it, equal input gives equal output, and Pele draws the result with an icon in every tile.
 */
import { renderAsync } from 'pele/lazy';
import { describe, expect, it } from 'vitest';
import { checkArchDiagram } from './archDiagram.pure';
import { architectureIcon } from './diagramIcons';
import { AZURE_ICONS } from './azureIcons';
import { markdownOf, mermaidOf, node, valid, withNodes } from './archDiagram.fixtures';

describe('checkArchDiagram: output', () => {
  describe('Markdown', () => {
    it('writes the architecture-beta block with every group, node and edge once', () => {
      const markdown = markdownOf(valid());
      const lines = mermaidOf(markdown);
      expect(lines[0]).toBe('architecture-beta');
      expect(lines.slice(1)).toEqual([
        '    group platform(cloud)[Platform]',
        '    group data[Data tier] in platform',
        '    service web(app)[Web app]',
        '    service api(api)[Orders API] in platform',
        '    service db(database)[Orders DB] in data',
        '    web:R -- L:api',
        '    api:B --> T:db',
      ]);
    });

    it('defaults the sides to R and L, draws an arrow only for arrow:true, and writes "in" only when a group is set', () => {
      const lines = mermaidOf(markdownOf(withNodes([node('a'), node('b')], { edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'b', arrow: false }, { from: 'b', to: 'a', arrow: true }] })));
      expect(lines.filter((l) => l.includes('--'))).toEqual(['    a:R -- L:b', '    a:R -- L:b', '    b:R --> L:a']);
      expect(lines.filter((l) => /\bin\b/.test(l))).toEqual([]);
    });

    it('closes the Markdown fence and lists one source line per node', () => {
      const markdown = markdownOf(valid());
      expect(markdown.match(/^```/gm)).toHaveLength(2);
      expect(markdown.startsWith('```mermaid\narchitecture-beta\n')).toBe(true);
      const afterFence = markdown.split('\n```\n')[1];
      expect(afterFence).toBe('\nSources\n\n- Web app: web/src/main.tsx\n- Orders API: server/orders.ts:42\n- Orders DB: https://example.com/docs/orders-db?x=1\n');
    });

    it('returns the checked diagram with the same nodes, groups and edges', () => {
      const result = checkArchDiagram(valid());

      if (!result.ok) throw new Error('expected a pass');
      expect(result.diagram.nodes.map((n) => n.id)).toEqual(['web', 'api', 'db']);
      expect(result.diagram.groups.map((g) => g.id)).toEqual(['platform', 'data']);
      expect(result.diagram.edges).toHaveLength(2);
    });

    it('drops extra keys on items: they never reach the output or the diagram', () => {
      const hostileNode = JSON.parse('{"id":"a","label":"Svc","icon":"server","source":"src/a.ts","onclick":"alert(1)","style":"fill:red","__proto__":{"polluted":"yes"}}');
      const hostileGroup = JSON.parse('{"id":"g","label":"Tier","onclick":"alert(2)","__proto__":{"polluted":"yes"}}');
      const hostileEdge = JSON.parse('{"from":"a","to":"b","style":"stroke:red","onclick":"alert(3)"}');
      const result = checkArchDiagram({ nodes: [hostileNode, node('b')], groups: [hostileGroup], edges: [hostileEdge], onclick: 'alert(4)' });

      if (!result.ok) throw new Error(JSON.stringify(result.errors));
      expect(result.markdown).not.toMatch(/alert|onclick|style|polluted|fill:red|stroke:red/);
      expect(JSON.stringify(result.diagram)).not.toMatch(/alert|onclick|style|polluted/);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });
  });

  describe('determinism', () => {
    it('gives equal output for equal input and ignores key order', () => {
      const a = checkArchDiagram(valid());
      const b = checkArchDiagram(JSON.parse(JSON.stringify(valid())));
      expect(b).toEqual(a);

      const reordered = {
        edges: valid().edges.map((e) => Object.fromEntries(Object.entries(e).reverse())),
        nodes: valid().nodes.map((n) => Object.fromEntries(Object.entries(n).reverse())),
        groups: valid().groups.map((g) => Object.fromEntries(Object.entries(g).reverse())),
      };

      expect(checkArchDiagram(reordered)).toEqual(a);
    });

    it('does not change a candidate it was given', () => {
      const input = valid();
      const before = JSON.stringify(input);
      checkArchDiagram(input);
      expect(JSON.stringify(input)).toBe(before);
    });
  });
});

/** What Pele drew inside the icon slot of the tile for `name`: the part of the SVG after the slot's opening tag. */
function slotOf(svg: string, name: string): string {
  const after = svg.split(`data-icon="${name}"`)[1];

  return after === undefined ? '' : after.slice(after.indexOf('>') + 1, after.indexOf('</svg>') + 6);
}

describe('checkArchDiagram: the Markdown renders with Pele', () => {
  it('draws a non-empty icon for every node, as the export does', async () => {
    const azure = Object.keys(AZURE_ICONS)[0];
    // Pele draws its own icon for cloud, database, disk, internet and server, so these names come from Sotai's table only.
    const icons = ['queue', 'lock', 'gateway', 'cache', 'bell', 'layers'];

    const result = checkArchDiagram({
      groups: [{ id: 'platform', label: 'Platform', icon: 'workflow' }],
      nodes: [...icons, azure].map((icon, n) => node(`n${n}`, { icon, label: `Service ${n}`, group: 'platform' })),
      edges: [{ from: 'n0', to: 'n1' }, { from: 'n1', to: 'n2', arrow: true }],
    });

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const mermaid = mermaidOf(result.markdown).join('\n');
    const { svg } = await renderAsync(mermaid, { idPrefix: 'arch-check', links: false, images: false, icons: architectureIcon });

    for (const icon of [...icons, 'workflow', azure]) {
      expect(slotOf(svg, icon), `the tile for "${icon}" is empty`).toContain('<svg');
    }

    for (let n = 0; n <= icons.length; n++) expect(svg).toContain(`Service ${n}`);
    expect(svg).not.toMatch(/<image\b|<img\b|\bhref=|xlink:href/);
  }, 30_000);
});
