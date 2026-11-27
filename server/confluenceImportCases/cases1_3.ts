import { describe, expect, it } from "vitest";
import { assignPaths, composePageBody, type PathAssignable } from "../confluenceImport.js";



export function cases1_3():void {


  describe('assignPaths (tree -> folders, translit reuse)', () => {
    it('a page with imported children becomes dir/index.md; a leaf becomes dir/page.md', () => {
      const pages = new Map<string, PathAssignable>([
        ['root', { id: 'root', title: 'Root', children: ['a', 'b'] }],
        ['a', { id: 'a', title: 'Section A', children: ['a1'] }], // goes through translitSlug
        ['a1', { id: 'a1', title: 'Leaf One', children: [] }],
        ['b', { id: 'b', title: 'Leaf B', children: [] }],
      ]);

      const rel = assignPaths('root', pages, '');
      expect(rel.get('root')).toBe('index.md');
      expect(rel.get('a')).toBe('section-a/index.md'); // has an imported child -> directory
      expect(rel.get('a1')).toBe('section-a/leaf-one.md');
      expect(rel.get('b')).toBe('leaf-b.md'); // no children -> plain file, not a directory
    });

    it('nests under a non-empty baseDir (targetPath) instead of the space root', () => {
      const pages = new Map<string, PathAssignable>([
        ['root', { id: 'root', title: 'Root', children: ['a'] }],
        ['a', { id: 'a', title: 'Child', children: [] }],
      ]);

      const rel = assignPaths('root', pages, 'imported/confluence');
      expect(rel.get('root')).toBe('imported/confluence/index.md');
      expect(rel.get('a')).toBe('imported/confluence/child.md');
    });

    it('gives colliding sibling slugs a -2, -3, ... suffix, in child order', () => {
      const pages = new Map<string, PathAssignable>([
        ['root', { id: 'root', title: 'Root', children: ['a', 'b', 'c'] }],
        ['a', { id: 'a', title: 'Notes', children: [] }],
        ['b', { id: 'b', title: 'Notes', children: [] }],
        ['c', { id: 'c', title: 'Notes', children: [] }],
      ]);

      const rel = assignPaths('root', pages, '');
      expect(rel.get('a')).toBe('notes.md');
      expect(rel.get('b')).toBe('notes-2.md');
      expect(rel.get('c')).toBe('notes-3.md');
    });

    it('a child whose page was never fetched (e.g. filtered by includeChildren=false) is simply skipped, not a dangling directory', () => {
      const pages = new Map<string, PathAssignable>([['root', { id: 'root', title: 'Root', children: ['ghost'] }]]);
      const rel = assignPaths('root', pages, '');
      expect(rel.get('root')).toBe('index.md'); // root itself has no FETCHED children -> stays a leaf-shaped root (still index.md, since it's the root)
      expect(rel.has('ghost')).toBe(false);
    });
  });


  describe('composePageBody (round 19 point 5b: valid `[!NOTE]` placeholder for a page that converted to nothing)', () => {
    it('a page with real converted content is used as-is -- no placeholder inserted', () => {
      const body = composePageBody('Hello', 'Some **real** content.');
      expect(body).toBe('# Hello\n\nSome **real** content.\n');
      expect(body).not.toContain('[!NOTE]');
    });

    it('an empty conversion result (genuinely blank page, or macro-only content this importer drops) gets a `[!NOTE]` placeholder -- valid bracket syntax, never the broken `> !NOTE`', () => {
      const body = composePageBody('Empty Page', '');
      expect(body).toContain('# Empty Page');
      expect(body).toContain('> [!NOTE]');
      expect(body).not.toMatch(/>\s*!NOTE(?!\])/); // never the broken bracket-less form
    });

    it('a conversion result that is whitespace-only is treated the same as empty', () => {
      const body = composePageBody('Whitespace Only', '   \n\n  ');
      expect(body).toContain('> [!NOTE]');
    });
  });
}
