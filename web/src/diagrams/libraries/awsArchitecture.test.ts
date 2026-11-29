// @vitest-environment jsdom
/**
 * The AWS-style board preset (ADR 0031): six group boxes and 25 service tiles, drawn by Sotai. Each item must place on
 * a board as one unit: text bound to its tile, one group per item, nothing Excalidraw has to repair, nothing the
 * whiteboard self-check rejects.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { LibraryItem } from '@excalidraw/excalidraw/types';
import { getPresetLibraryItems } from './presetLibraries';

const aws = getPresetLibraryItems().filter((item) => item.id.startsWith('sotai-aws:'));

const isGroupBox = (item: LibraryItem) => item.elements.some((el) => el.type === 'rectangle' && el.backgroundColor === 'transparent');

const groupBoxes = aws.filter(isGroupBox);

const tiles = aws.filter((item) => !isGroupBox(item));

const textOf = (item: LibraryItem) => item.elements.flatMap((el) => (el.type === 'text' ? [el.text] : []));

describe('AWS architecture preset: content', () => {
  it('holds the six group boxes and the 25 service tiles of the ADR', () => {
    expect(groupBoxes.map((item) => item.name)).toEqual(['AWS Cloud', 'Region', 'Availability Zone', 'VPC', 'Public subnet', 'Private subnet']);
    expect(tiles).toHaveLength(25);
    expect(tiles.map((item) => item.name)).toEqual(expect.arrayContaining(['EC2', 'S3', 'RDS', 'Load balancer', 'API Gateway', 'IAM']));
  });

  it('is drawn from rectangles and text only: no embedded image, so no vendor artwork', () => {
    expect(new Set(aws.flatMap((item) => item.elements.map((el) => el.type)))).toEqual(new Set(['rectangle', 'text']));
  });

  it('shows each item under its own name, and the name is the text drawn on it', () => {
    expect(new Set(aws.map((item) => item.name)).size).toBe(aws.length);

    for (const item of aws) expect(textOf(item), item.id).toEqual([item.name]);
  });
});

describe('AWS architecture preset: one item places as one unit', () => {
  it('binds each tile label to its rectangle in both directions, so the label travels with the tile', () => {
    for (const item of tiles) {
      const byId = new Map(item.elements.map((el) => [el.id, el]));
      const [label] = item.elements.filter((el) => el.type === 'text');
      const container = label.type === 'text' && label.containerId ? byId.get(label.containerId) : undefined;
      expect(container?.type, `${item.id}: label has no rectangle`).toBe('rectangle');
      expect(container?.boundElements, item.id).toEqual([{ type: 'text', id: label.id }]);
    }
  });

  it('puts all elements of an item in one group, and no two items share a group or an element id', () => {
    const groupOwner = new Map<string, string>();
    const elementOwner = new Map<string, string>();

    for (const item of aws) {
      const groups = new Set(item.elements.flatMap((el) => el.groupIds));
      expect(groups.size, `${item.id}: elements are not in one group`).toBe(1);

      for (const el of item.elements) expect(el.groupIds, `${item.id}/${el.id}`).toEqual([...groups]);

      for (const group of groups) {
        expect(groupOwner.get(group), `group ${group} is used by two items`).toBeUndefined();
        groupOwner.set(group, item.id);
      }

      for (const el of item.elements) {
        expect(elementOwner.get(el.id), `element ${el.id} is in two items`).toBeUndefined();
        elementOwner.set(el.id, item.id);
      }
    }
  });
});

describe('AWS architecture preset: what Excalidraw does with it', () => {
  // Excalidraw's own `restoreLibraryItems` runs over every library the board loads. It refreshes revision fields; any
  // other change means an element was missing a field or held a wrong one, and the tile would draw differently.
  const REVISION_FIELDS = new Set(['index', 'version', 'versionNonce', 'updated']);
  let restored: readonly LibraryItem[];

  beforeAll(async () => {
    // The bundle measures text with a canvas context at import time; jsdom has none.
    HTMLCanvasElement.prototype.getContext = (() => ({})) as unknown as HTMLCanvasElement['getContext'];
    const { restoreLibraryItems } = await import('@excalidraw/excalidraw');
    restored = restoreLibraryItems(aws, 'published');
  }, 60_000);

  it('restores every item with the same elements, apart from revision fields', () => {
    expect(restored).toHaveLength(aws.length);
    const changes: string[] = [];
    aws.forEach((item, n) => {
      const after = restored[n];

      if (after.elements.length !== item.elements.length) changes.push(`${item.id}: ${item.elements.length} elements became ${after.elements.length}`);
      item.elements.forEach((before, k) => {
        const el = after.elements[k] as unknown as Record<string, unknown>;

        for (const key of new Set([...Object.keys(before), ...Object.keys(el)])) {
          if (REVISION_FIELDS.has(key)) continue;

          if (JSON.stringify((before as unknown as Record<string, unknown>)[key]) !== JSON.stringify(el[key])) changes.push(`${before.id}.${key}`);
        }
      });
    });
    expect(changes).toEqual([]);
  });
});
