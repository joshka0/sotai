// @vitest-environment node
import { expect, test } from 'vitest';
import { syncInvalidIndices } from '@excalidraw/element';
import { insertBoardText, editBoardText } from './boardText';
import { applyLocalElements } from './boardYdoc';
import { element, historyPair, rectangle, textElement } from './board.acceptance.steps';

const metrics = { getLineWidth: (text: string) => Array.from(text).length * 10 };

const idle = { getLineWidth: () => 1 };

const expected = (text: ReturnType<typeof textElement>) => ({ id: text.id, version: text.version, versionNonce: text.versionNonce });

test('BRD-101/110 portable insertion preserves Unicode and lines with a fresh ordered ID', () => {
  const input = syncInvalidIndices([rectangle('existing')]);
  const before = structuredClone(input);
  const text = 'A café 🧭\nمرحبا\n文書';
  const result = insertBoardText(input, { x: 30, y: 50 }, text, metrics, idle);
  expect(result.type).toBe('created');

  if (result.type !== 'created') throw new Error('text insertion failed');
  expect(result.element).toMatchObject({ type: 'text', x: 30, y: 50, text, originalText: text, containerId: null, isDeleted: false });
  expect(result.element.id).not.toBe('existing');
  expect(result.element.index! > 'a0').toBe(true);
  expect(result.element.width).toBeGreaterThan(0);
  expect(result.element.height).toBeGreaterThan(20);
  expect(input).toEqual(before);
});

test('BRD-101/163/244 accepted whole-text edit commits once, converges and undoes without character merging', () => {
  const text = textElement('text');
  const unrelated = rectangle('unrelated');
  const f = historyPair([text, unrelated]);

  try {
    const edited = editBoardText([text, unrelated], expected(text), 'Accepted 🧭\r\nSecond line', metrics, idle);
    expect(edited.type).toBe('changed');

    if (edited.type !== 'changed') throw new Error('valid text edit failed');
    expect(edited.element).toMatchObject({ id: 'text', originalText: 'Accepted 🧭\nSecond line', text: 'Accepted 🧭\nSecond line' });
    expect(edited.element.version).toBeGreaterThan(text.version);
    applyLocalElements(f.a, f.rootsA.elements, [edited.element]);
    f.toPeer();
    expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
    expect(f.history.undo()).toEqual({ applied: ['text'], skipped: [] });
    expect(element(f.rootsA.elements, 'text')).toMatchObject({ originalText: text.originalText, text: text.text });
    expect(element(f.rootsA.elements, 'unrelated')).toEqual(unrelated);
    expect(f.history.redo()).toEqual({ applied: ['text'], skipped: [] });
    expect(element(f.rootsA.elements, 'text')).toMatchObject({ originalText: 'Accepted 🧭\nSecond line' });
  } finally {
    f.dispose();
  }
});

test.each([{ version: 5 }, { versionNonce: 999 }])('BRD-040/111/233 stale text receipt preserves the peer version: %j', (patch) => {
  const previous = textElement();
  const current = { ...previous, ...patch, text: 'Peer accepted text', originalText: 'Peer accepted text' };
  const before = structuredClone(current);
  expect(editBoardText([current], expected(previous), 'Old local input', metrics, idle)).toEqual({ type: 'invalid', reason: 'conflict' });
  expect(current).toEqual(before);
});

test.each([{ isDeleted: true }, { locked: true }, { containerId: 'shape' }])('BRD-105/109 protected text cannot be edited as a free label: %j', (patch) => {
  const text = textElement('text', patch);
  const before = structuredClone(text);
  expect(editBoardText([text], expected(text), 'Changed', metrics, idle).type).toBe('invalid');
  expect(text).toEqual(before);
});

test('BRD-088/101 unchanged normalized text creates no edit and insertion of empty text creates no element', () => {
  const text = textElement('text', { text: 'First\nSecond', originalText: 'First\nSecond' });
  expect(editBoardText([text], expected(text), 'First\r\nSecond', metrics, idle)).toEqual({ type: 'unchanged' });
  expect(insertBoardText([text], { x: 0, y: 0 }, '', metrics, idle)).toEqual({ type: 'unchanged' });
});

test.each([NaN, Infinity, -1])('BRD-257 invalid text measurement %s cannot publish a partial edit', (width) => {
  const text = textElement();
  const input = [text];
  const before = structuredClone(input);
  const broken = { getLineWidth: () => width };
  expect(editBoardText(input, expected(text), 'Changed text', broken, idle)).toEqual({ type: 'invalid', reason: 'invalid-scene' });
  expect(insertBoardText(input, { x: 0, y: 0 }, 'New text', broken, idle)).toEqual({ type: 'invalid' });
  expect(input).toEqual(before);
});
