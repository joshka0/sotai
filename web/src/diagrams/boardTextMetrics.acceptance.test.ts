// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { measureText, charWidth } from '@excalidraw/element';
import { getFontString } from '@excalidraw/common';
import { moveBoardShape } from './boardMove';
import { withBoardTextMetrics } from './boardTextMetrics';
import { arrow, rectangle, textElement } from './board.acceptance.steps';

const label = textElement('label', { containerId: 'arrow', text: 'Bound label', originalText: 'Bound label', width: 100, height: 25 });

const source = () => [
  rectangle('a', { boundElements: [{ id: 'arrow', type: 'arrow' }] }),
  rectangle('b', { x: 300, boundElements: [{ id: 'arrow', type: 'arrow' }] }),
  arrow('arrow', {
    startBinding: { elementId: 'a', focus: 0, gap: 5 },
    endBinding: { elementId: 'b', focus: 0, gap: 5 },
    boundElements: [{ id: 'label', type: 'text' }],
  }),
  label,
];

const idle = { getLineWidth: () => 3 };

test('BRD-255 bound-arrow move uses an explicit provider without browser DOM and preserves bindings', () => {
  expect(typeof document).toBe('undefined');
  const input = source();
  const before = structuredClone(input);
  const metrics = { getLineWidth: vi.fn((text: string) => text.length * 12) };
  const moved = moveBoardShape(input, 'a', 40, 25, metrics, idle);
  expect(moved.type).toBe('changed');

  if (moved.type !== 'changed') throw new Error('valid bound-arrow move failed');
  expect(metrics.getLineWidth).toHaveBeenCalled();
  expect(input).toEqual(before);
  expect(moved.elements.find((e) => e.id === 'a')).toMatchObject({ x: 40, y: 25 });
  expect(moved.elements.find((e) => e.id === 'arrow')).toMatchObject({
    startBinding: { elementId: 'a', focus: 0, gap: 5 },
    endBinding: { elementId: 'b', focus: 0, gap: 5 },
  });
  expect(moved.elements.find((e) => e.id === 'label')).toMatchObject({ containerId: 'arrow', originalText: 'Bound label' });
});

test.each([NaN, Infinity, -1, 'throw'] as const)('BRD-257 invalid measurement %s leaves every source element unchanged', (width) => {
  const input = source();
  const before = structuredClone(input);

  const metrics = {
    getLineWidth() {
      if (width === 'throw') throw new Error('fixture measurement failure');

      return width;
    },
  };

  expect(moveBoardShape(input, 'a', 40, 25, metrics, idle)).toEqual({ type: 'invalid', reason: 'invalid-scene' });
  expect(input).toEqual(before);
  const recovered = moveBoardShape(input, 'a', 40, 25, { getLineWidth: (text) => text.length * 8 }, idle);
  expect(recovered.type).toBe('changed');
});

test('BRD-256 the same glyph and font use each board provider and return to an idle provider', () => {
  const font = getFontString(label);
  const a = { getLineWidth: vi.fn(() => 11) };
  const b = { getLineWidth: vi.fn(() => 37) };
  const width = (provider: typeof a) => withBoardTextMetrics(provider, idle, [label], () => charWidth.calculate('Q', font));
  expect(width(a)).toBe(11);
  expect(width(b)).toBe(37);
  expect(a.getLineWidth).toHaveBeenCalled();
  expect(b.getLineWidth).toHaveBeenCalled();
  expect(charWidth.calculate('Q', font)).toBe(3);
  charWidth.clearCache(font);
});

test('BRD-256 nested board operations restore their caller provider even after a failure', () => {
  const font = getFontString(label);
  const a = { getLineWidth: () => 11 };
  const b = { getLineWidth: () => 37 };
  withBoardTextMetrics(a, idle, [label], () => {
    expect(measureText('Q', font, label.lineHeight).width).toBe(11);
    expect(() =>
      withBoardTextMetrics(b, idle, [label], () => {
        expect(measureText('Q', font, label.lineHeight).width).toBe(37);
        throw new Error('fixture failure');
      }),
    ).toThrow('fixture failure');
    expect(measureText('Q', font, label.lineHeight).width).toBe(11);
  });
  expect(measureText('Q', font, label.lineHeight).width).toBe(3);
});
