/**
 * Vendor icon tables behind `architectureIcon` (ADR 0031): `azure:<name>` is Microsoft's bundled set, `aws:<name>` is
 * the machine-local set. Pele inserts the markup unfiltered, so every Azure drawing must be inert, and a prefix must
 * never reach another table.
 */
import { describe, expect, it } from 'vitest';
import { architectureIcon } from './diagramIcons';
import { AZURE_ICONS } from './azureIcons';
import { LOCAL_ICONS } from './localIcons';

const azureNames = Object.keys(AZURE_ICONS);

describe('architectureIcon: vendor tables', () => {
  it('holds the Azure set', () => {
    expect(azureNames.length).toBeGreaterThanOrEqual(71);
  });

  it.each(azureNames.map((name) => [name]))('%s is one inert SVG with a viewBox', (name) => {
    const svg = architectureIcon(name);
    expect(svg).toBe(AZURE_ICONS[name]);
    expect(svg).toMatch(/^<svg\b[^>]*\bviewBox="[^"]+"/);
    expect(svg!.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).not.toMatch(/\bon\w+\s*=|\bhref\s*=|<image|<style|<script|<foreignObject|javascript:/i);

    // Gradients are local references only.
    for (const [, ref] of svg!.matchAll(/url\(([^)]*)\)/g)) expect(ref, `${name} refers outside the icon`).toMatch(/^#/);
  });

  it('returns each Azure markup unchanged on every call', () => {
    const name = azureNames[0];
    expect(architectureIcon(name)).toBe(architectureIcon(name));
  });

  it.each(['azure:__proto__', 'azure:constructor', 'azure:toString', 'azure:hasOwnProperty', 'aws:__proto__', 'aws:constructor', 'aws:toString', 'azure:', 'azure:no-such-service'])(
    'returns null for %s',
    (name) => {
      expect(architectureIcon(name)).toBeNull();
    },
  );
});
