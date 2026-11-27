/**
 * A clean checkout has an empty shared/localIcons.ts (the AWS icons are not redistributable). The checker must then
 * reject every `aws:` icon, so a diagram never ships a tile that only one machine can draw.
 */
import { describe, expect, it, vi } from 'vitest';
import { checkArchDiagram } from './archDiagram.pure';
import { architectureIcon } from './diagramIcons';

vi.mock('./localIcons', () => ({ LOCAL_ICONS: {} }));

describe('checkArchDiagram with no local AWS icons', () => {
  it.each(['aws:amazon-athena', 'aws:aws-lambda', 'aws:'])('rejects the icon %s on a node and on a group', (icon) => {
    const node = { id: 'fn', label: 'Handler', icon, source: 'src/handler.ts' };
    const result = checkArchDiagram({ nodes: [node], groups: [{ id: 'g', label: 'Cloud', icon }] });
    expect(result.ok).toBe(false);

    if (!result.ok) expect(result.errors.map((e) => e.at)).toEqual(['groups[0].icon', 'nodes[0].icon']);
    expect(architectureIcon(icon)).toBeNull();
  });

  it('still accepts a generic icon', () => {
    const nodes = [{ id: 'a', label: 'A', icon: 'cloud', source: 'src/a.ts' }];
    expect(checkArchDiagram({ nodes }).ok).toBe(true);
  });
});
