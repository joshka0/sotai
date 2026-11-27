// @vitest-environment node
import { expect, test } from 'vitest';
import { isArrowElement } from '@excalidraw/element';
import type { ExcalidrawArrowElement, ExcalidrawElement } from '@excalidraw/element/types';
import { bindArrowEndpoint, type BoardBindingResult } from './boardBinding';
import { arrow, rectangle, textElement } from './board.acceptance.steps';

function changed(result: BoardBindingResult) {
  expect(result.type).toBe('changed');

  if (result.type !== 'changed') throw new Error(`binding rejected a valid scene: ${JSON.stringify(result)}`);

  return result;
}

function byId(elements: readonly ExcalidrawElement[], id: string) {
  const value = elements.find((value) => value.id === id);

  if (!value) throw new Error(`missing scene element ${id}`);

  return value;
}

function boundArrow(elements: readonly ExcalidrawElement[]): ExcalidrawArrowElement {
  const value = byId(elements, 'arrow');

  if (!isArrowElement(value)) throw new Error('fixture arrow type changed');

  return value;
}

function scene() {
  return [rectangle('a'), rectangle('b', { x: 300 }), arrow(), rectangle('unrelated', { y: 800, customData: { import: { keep: ['legacy'] } } })];
}

test.each(['start', 'end'] as const)(
  'BRD-022/112/225/228/229/230 straight arrow %s binding is reciprocal, copied and legacy-readable without DOM',
  (endpoint) => {
    const source = scene();
    const before = structuredClone(source);
    const target = endpoint === 'start' ? 'a' : 'b';
    const result = changed(bindArrowEndpoint(source, 'arrow', endpoint, target));
    const value = boundArrow(result.elements);
    const binding = endpoint === 'start' ? value.startBinding : value.endBinding;
    expect(binding).toMatchObject({ elementId: target, focus: expect.any(Number), gap: expect.any(Number) });
    expect(binding && Object.keys(binding).sort()).toEqual(['elementId', 'focus', 'gap']);
    expect(byId(result.elements, target).boundElements).toContainEqual({ id: 'arrow', type: 'arrow' });
    expect(new Set(result.changedIds)).toEqual(new Set([target, 'arrow']));
    expect(value).toMatchObject({
      id: 'arrow',
      x: 105,
      y: 50,
      width: 190,
      height: 0,
      points: [
        [0, 0],
        [190, 0],
      ],
      startArrowhead: null,
      endArrowhead: 'arrow',
    });
    expect(byId(result.elements, 'unrelated')).toEqual(before[3]);
    expect(source).toEqual(before);

    for (const original of source) {
      const next = byId(result.elements, original.id);
      expect(next.index).toBe(original.index);

      if (result.changedIds.includes(original.id)) expect(next.version).toBeGreaterThan(original.version);
    }

    const wire: unknown = JSON.parse(JSON.stringify(result.elements));
    expect(wire).toContainEqual(
      expect.objectContaining({
        id: 'arrow',
        type: 'arrow',
        [endpoint === 'start' ? 'startBinding' : 'endBinding']: { elementId: target, focus: 0, gap: 5 },
        startArrowhead: null,
        endArrowhead: 'arrow',
        points: [
          [0, 0],
          [190, 0],
        ],
      }),
    );
    expect(wire).toContainEqual(expect.objectContaining({ id: 'unrelated', customData: { import: { keep: ['legacy'] } } }));
  },
);

test.each(['start', 'end'] as const)(
  'BRD-112/114/228/229/262 rebinding %s keeps the opposite legacy binding and removes only the previous target reference',
  (endpoint) => {
    const source = [
      rectangle('a', {
        boundElements: [
          { id: 'arrow', type: 'arrow' },
          { id: 'label', type: 'text' },
        ],
      }),
      rectangle('b', { x: 300, boundElements: [{ id: 'arrow', type: 'arrow' }] }),
      rectangle('c', { y: 300 }),
      arrow('arrow', { startBinding: { elementId: 'a', focus: 0.25, gap: 5 }, endBinding: { elementId: 'b', focus: -0.5, gap: 7 }, startArrowhead: 'diamond' }),
      textElement('label', { containerId: 'a' }),
    ];

    const before = structuredClone(source);
    const result = changed(bindArrowEndpoint(source, 'arrow', endpoint, 'c'));
    const value = boundArrow(result.elements);

    if (endpoint === 'start') {
      expect(value.endBinding).toEqual({ elementId: 'b', focus: -0.5, gap: 7 });
      expect(byId(result.elements, 'b')).toEqual(before[1]);
      expect.soft(byId(result.elements, 'a').boundElements).toEqual([{ id: 'label', type: 'text' }]);
    } else {
      expect(value.startBinding).toEqual({ elementId: 'a', focus: 0.25, gap: 5 });
      expect(byId(result.elements, 'a')).toEqual(before[0]);
      expect.soft(byId(result.elements, 'b').boundElements ?? []).toEqual([]);
    }

    expect(value.startArrowhead).toBe('diamond');
    expect(byId(result.elements, 'c').boundElements).toContainEqual({ id: 'arrow', type: 'arrow' });
    expect(byId(result.elements, 'label')).toEqual(before[4]);
    expect(source).toEqual(before);
  },
);

test.each(['start', 'end'] as const)('BRD-112/114 unbinding %s removes only its reciprocal reference', (endpoint) => {
  const source = [
    rectangle('a', { boundElements: [{ id: 'arrow', type: 'arrow' }] }),
    rectangle('b', { x: 300, boundElements: [{ id: 'arrow', type: 'arrow' }] }),
    arrow('arrow', { startBinding: { elementId: 'a', focus: 0.25, gap: 5 }, endBinding: { elementId: 'b', focus: -0.25, gap: 7 } }),
  ];

  const result = changed(bindArrowEndpoint(source, 'arrow', endpoint, null));
  const value = boundArrow(result.elements);
  expect(endpoint === 'start' ? value.startBinding : value.endBinding).toBeNull();
  expect(endpoint === 'start' ? value.endBinding : value.startBinding).toEqual(
    endpoint === 'start' ? boundArrow(source).endBinding : boundArrow(source).startBinding,
  );
  expect(byId(result.elements, endpoint === 'start' ? 'a' : 'b').boundElements ?? []).not.toContainEqual({ id: 'arrow', type: 'arrow' });
  expect(byId(result.elements, endpoint === 'start' ? 'b' : 'a').boundElements).toContainEqual({ id: 'arrow', type: 'arrow' });
});

test.each(['start', 'end'] as const)('BRD-112/114/263 when both ends share a target, unbinding %s retains its reciprocal arrow reference', (endpoint) => {
  const source = [
    rectangle('a', { boundElements: [{ id: 'arrow', type: 'arrow' }] }),
    arrow('arrow', { startBinding: { elementId: 'a', focus: 0.25, gap: 5 }, endBinding: { elementId: 'a', focus: -0.25, gap: 7 } }),
  ];

  const result = changed(bindArrowEndpoint(source, 'arrow', endpoint, null));
  const value = boundArrow(result.elements);
  expect(endpoint === 'start' ? value.startBinding : value.endBinding).toBeNull();
  expect((endpoint === 'start' ? value.endBinding : value.startBinding)?.elementId).toBe('a');
  expect(byId(result.elements, 'a').boundElements).toEqual([{ id: 'arrow', type: 'arrow' }]);
});

test('BRD-033/229 unbinding an already free endpoint leaves every stored value unchanged', () => {
  const source = scene();
  const before = structuredClone(source);
  const result = bindArrowEndpoint(source, 'arrow', 'start', null);
  expect(result).toEqual({ type: 'unchanged', elements: before });
  expect(source).toEqual(before);
});

for (const [name, source, arrowId, target, reason] of [
  ['missing arrow', scene(), 'missing', 'a', 'invalid-arrow'],
  ['locked arrow', [rectangle('a'), arrow('arrow', { locked: true })], 'arrow', 'a', 'invalid-arrow'],
  ['deleted arrow', [rectangle('a'), arrow('arrow', { isDeleted: true })], 'arrow', 'a', 'invalid-arrow'],
  ['non-arrow source', [rectangle('a')], 'a', null, 'invalid-arrow'],
  ['missing target', scene(), 'arrow', 'missing', 'invalid-target'],
  ['deleted target', [rectangle('a', { isDeleted: true }), arrow()], 'arrow', 'a', 'invalid-target'],
  ['arrow target', [arrow(), arrow('other')], 'arrow', 'other', 'invalid-target'],
  ['bound-text target', [rectangle('a'), textElement('label', { containerId: 'a' }), arrow()], 'arrow', 'label', 'invalid-target'],
  ['duplicate IDs', [rectangle('a'), rectangle('a'), arrow()], 'arrow', 'a', 'invalid-scene'],
  ['fractional version', [rectangle('a', { version: 1.5 }), arrow()], 'arrow', 'a', 'invalid-scene'],
  ['negative version', [rectangle('a', { version: -1 }), arrow()], 'arrow', 'a', 'invalid-scene'],
  ['unsafe version', [rectangle('a', { version: Number.MAX_SAFE_INTEGER + 1 }), arrow()], 'arrow', 'a', 'invalid-scene'],
] as const)
  test(`BRD-030/112/114 ${name} rejects atomically without changing the source`, () => {
    const before = structuredClone(source);
    expect(bindArrowEndpoint(source, arrowId, 'start', target)).toEqual({ type: 'invalid', reason });
    expect(source).toEqual(before);
  });

test('BRD-105/112/255 a valid bound-arrow label can bind portably without browser text APIs', () => {
  const source = [
    rectangle('a'),
    arrow('arrow', { boundElements: [{ id: 'label', type: 'text' }] }),
    textElement('label', { x: 150, y: 30, width: 80, height: 25, text: 'Legacy label', originalText: 'Legacy label', containerId: 'arrow' }),
  ];

  const before = structuredClone(source);
  const result = changed(bindArrowEndpoint(source, 'arrow', 'start', 'a'));
  expect(boundArrow(result.elements).startBinding?.elementId).toBe('a');
  expect(byId(result.elements, 'label')).toMatchObject({ id: 'label', text: 'Legacy label', containerId: 'arrow' });
  expect(source).toEqual(before);
});
