import { describe, expect, it } from "vitest";
import { as, call, editor, granted, ok, outsider, slug, text } from './fixture.js';

export function registerPropertyKeys(): void {


  // -------------------------------------------------------------------------
  describe('sotai_list_properties', () => {
    type Row = { key: string; type: string; declared: boolean; pages: number; samples: unknown[] };

    const rowOf = (rows: Row[], key: string): Row | undefined => rows.find((x) => x.key === key);

    it('lists keys with type, page count and samples over the pages the caller can open', async () => {
      const r = ok<{ properties: Row[]; source: string; truncated: boolean }>(await call(as(editor, ['read']), 'sotai_list_properties', { space: slug }));
      expect(r.source).toBe('sotai');
      expect(r.truncated).toBe(false);
      expect(rowOf(r.properties, 'owner')).toMatchObject({ type: 'text', declared: false, pages: 3 }); // a, b, c — not eve's secret page
      expect(rowOf(r.properties, 'owner')!.samples).toEqual(expect.arrayContaining(['ann', 'bob']));
      expect(rowOf(r.properties, 'owner')!.samples).not.toContain('eve');
      expect(rowOf(r.properties, 'due')).toMatchObject({ type: 'date', declared: true, pages: 1 });
      expect(rowOf(r.properties, 'tags')).toMatchObject({ type: 'tags' });
      // declared by the space but used nowhere the caller can see: still listed, with no pages
      expect(rowOf(r.properties, 'declaredunused')).toMatchObject({ type: 'checkbox', declared: true, pages: 0, samples: [] });
      // never a key of a closed page or of a template, never the document's own id
      expect(rowOf(r.properties, 'clearance')).toBeUndefined();
      expect(rowOf(r.properties, 'tplkey')).toBeUndefined();
      expect(rowOf(r.properties, 'id')).toBeUndefined();
      // most used first
      const pages = r.properties.map((p) => p.pages);
      expect(pages).toEqual([...pages].sort((a, b) => b - a));
    });

    it('a reader with a grant on the closed page sees its key and value', async () => {
      const r = ok<{ properties: Row[] }>(await call(as(granted), 'sotai_list_properties', { space: slug }));
      expect(rowOf(r.properties, 'clearance')).toMatchObject({ pages: 1, samples: ['top'] });
      expect(rowOf(r.properties, 'owner')!.pages).toBe(4);
      expect(rowOf(r.properties, 'owner')!.samples).toContain('eve');
    });

    it('is refused for a stranger, as "space not found"', async () => {
      const r = await call(as(outsider), 'sotai_list_properties', { space: slug });
      expect(r.isError).toBe(true);
      expect(text(r)).toBe('space not found');
    });
  });
}
