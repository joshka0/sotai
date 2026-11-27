/**
 * The architecture icon table (ADR 0031). Pele inserts what the `icons` option returns without filtering, so every
 * answer must be safe markup from the fixed table, and a name from a diagram must never become markup.
 */
import { describe, expect, it } from 'vitest';
import { ARCHITECTURE_ICON_NAMES, architectureIcon } from './diagramIcons';

const DRAWING_ELEMENTS = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);

/** The five icons Mermaid's `architecture-beta` documents as built in. A diagram written for Mermaid must find them. */
const MERMAID_BUILT_IN = ['cloud', 'database', 'disk', 'internet', 'server'];

/** Names a diagram author can type (`[\w:-]`), plus strings no diagram can hold but a caller could pass. */
const NOT_IN_THE_TABLE = [
  'aws:s3',
  'logos:aws-s3',
  '',
  'Cloud',
  'CLOUD',
  'cloud ',
  '__proto__',
  'constructor',
  'toString',
  'hasOwnProperty',
  'valueOf',
  'cloud"><script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  'javascript:alert(1)',
];

describe('architectureIcon: every name in the table', () => {
  it('lists the icons Mermaid documents as built in', () => {
    expect(ARCHITECTURE_ICON_NAMES).toEqual(expect.arrayContaining(MERMAID_BUILT_IN));
  });

  it.each(ARCHITECTURE_ICON_NAMES.map((name) => [name]))('%s is one self-contained SVG that follows the theme colour', (name) => {
    const svg = architectureIcon(name);
    expect(svg).not.toBeNull();
    expect(svg).toMatch(/^<svg [^>]*\bviewBox="0 0 24 24"[^>]*>.+<\/svg>$/s);
    // Strokes use the text colour, so the icon is readable on the light and the dark theme.
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    // Only drawing elements: nothing that runs, loads or styles.
    const elements = [...svg!.matchAll(/<\/?([A-Za-z][\w-]*)/g)].map((match) => match[1]);
    expect(elements.filter((element) => element !== 'svg' && !DRAWING_ELEMENTS.has(element))).toEqual([]);
    expect(svg).not.toMatch(/\bon\w+\s*=|\bhref\s*=|javascript:|<script|<style|<foreignObject|<image|url\(/i);
    // Attribute values are valid XML: no bare `&`.
    expect(svg).not.toMatch(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/);
  });
});

describe('architectureIcon: a name that is not in the table', () => {
  it.each(NOT_IN_THE_TABLE.map((name) => [JSON.stringify(name), name]))('%s returns null, so the tile stays empty', (_label, name) => {
    expect(architectureIcon(name)).toBeNull();
  });
});
