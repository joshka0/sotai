// @vitest-environment node
import { expect, test } from 'vitest';
import { isArrowElement } from '@excalidraw/element';
import { insertBoardLinear } from './boardLinear';
import { insertBoardImage } from './boardImage';
import { applyLocalElements } from './boardYdoc';
import { element, historyPair, rectangle } from './board.acceptance.steps';

test('BRD-081 line construction keeps reversed drag points and gives a new scene element', () => {
  const result = insertBoardLinear([], 'line', { x: 200, y: 100 }, { x: 50, y: 40 }, 1);
  expect(result.type).toBe('created');

  if (result.type !== 'created') throw new Error('line creation failed');
  expect(result.elements).toEqual([
    expect.objectContaining({
      type: 'line',
      x: 200,
      y: 100,
      width: 150,
      height: 60,
      points: [
        [0, 0],
        [-150, -60],
      ],
    }),
  ]);
  expect(result.changedIds).toEqual([result.elements[0].id]);
});

test('BRD-112/116/163/164 arrow construction and both target references commit and undo as one action', () => {
  const input = [rectangle('a'), rectangle('b', { x: 300 })];
  const f = historyPair(input);

  try {
    const result = insertBoardLinear(input, 'arrow', { x: 105, y: 50 }, { x: 295, y: 50 }, 1);
    expect(result.type).toBe('created');

    if (result.type !== 'created') throw new Error('arrow creation failed');
    const arrow = result.elements.find(isArrowElement);

    if (!arrow) throw new Error('missing created arrow');
    expect(arrow).toMatchObject({ startBinding: { elementId: 'a', gap: 5 }, endBinding: { elementId: 'b', gap: 5 }, endArrowhead: 'arrow' });
    expect(arrow.startBinding?.focus === 0).toBe(true);
    expect(arrow.endBinding?.focus === 0).toBe(true);

    for (const id of ['a', 'b']) expect(result.elements.find((e) => e.id === id)?.boundElements).toEqual([{ id: arrow.id, type: 'arrow' }]);
    applyLocalElements(f.a, f.rootsA.elements, result.elements);
    f.toPeer();
    expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
    expect(new Set(f.history.undo().applied)).toEqual(new Set(['a', 'b', arrow.id]));
    expect(element(f.rootsA.elements, arrow.id).isDeleted).toBe(true);
    expect(element(f.rootsA.elements, 'a').boundElements).toBeNull();
    expect(element(f.rootsA.elements, 'b').boundElements).toBeNull();
    expect(f.history.canUndo()).toBe(false);
  } finally {
    f.dispose();
  }
});

test.each([0, -1, NaN, Infinity])('BRD-081 invalid zoom %s cannot create a line or binding', (zoom) => {
  const source = [rectangle('a')];
  const before = structuredClone(source);
  expect(insertBoardLinear(source, 'arrow', { x: 0, y: 0 }, { x: 20, y: 20 }, zoom)).toEqual({ type: 'invalid' });
  expect(source).toEqual(before);
});

test('BRD-089 a zero-length line drag creates no partial element', () => {
  expect(insertBoardLinear([], 'line', { x: 10, y: 10 }, { x: 10, y: 10 }, 1)).toEqual({ type: 'unchanged' });
});

test('BRD-122 portable image construction preserves its bytes and aspect ratio within the viewport', () => {
  const input = {
    id: '0123456789abcdef0123456789abcdef01234567',
    mimeType: 'image/png' as const,
    dataURL: 'data:image/png;base64,AQIDBA==',
    naturalWidth: 2000,
    naturalHeight: 1000,
    created: 123,
  };

  const inserted = insertBoardImage([], input, { x: 400, y: 300 }, 600, 1);
  expect(inserted.type).toBe('created');

  if (inserted.type !== 'created') throw new Error('image construction failed');
  expect(inserted.element).toMatchObject({ type: 'image', fileId: input.id, width: 600, height: 300, x: 100, y: 150 });
  expect(inserted.file).toEqual({ id: input.id, mimeType: 'image/png', dataURL: input.dataURL, created: 123, lastRetrieved: 123 });
});

test.each([{ id: '../outside' }, { dataURL: 'https://example.com/image.png' }, { naturalWidth: Infinity }])(
  'BRD-122/124 invalid image input %j cannot create an element',
  (patch) => {
    const input = {
      id: '0123456789abcdef0123456789abcdef01234567',
      mimeType: 'image/png' as const,
      dataURL: 'data:image/png;base64,AQIDBA==',
      naturalWidth: 80,
      naturalHeight: 40,
      created: 1,
      ...patch,
    };

    expect(insertBoardImage([], input, { x: 0, y: 0 }, 600, 1)).toEqual({ type: 'invalid' });
  },
);
