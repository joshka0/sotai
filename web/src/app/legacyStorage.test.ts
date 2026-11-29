// @vitest-environment jsdom
/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Browser storage" (B1 to B5).
 *
 * A browser that used the app before the rename holds localStorage keys that start with `folio:` or `folio.`. The app
 * now reads `sotai:` and `sotai.`. moveLegacyStorage runs once at app start and moves each old key to its new name,
 * so no saved setting or draft is lost. The old keys below are the names the previous build wrote.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { answersDraftKey, builderDraftKey, readDraft } from '../forms/draftStorage';
import { draftKey, loadDraft } from '../tables/views/viewDraft';
import type { TableView } from '@shared/contracts';
import { moveLegacyStorage } from './legacyStorage';

/** A Storage that lives in memory, so a test can make single calls fail. */
class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();
  failSet: (key: string) => boolean = () => false;
  get length(): number { return this.items.size; }
  key(index: number): string | null { return [...this.items.keys()][index] ?? null; }
  getItem(key: string): string | null { return this.items.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (this.failSet(key)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    this.items.set(key, String(value));
  }
  removeItem(key: string): void { this.items.delete(key); }
  clear(): void { this.items.clear(); }
  snapshot(): Record<string, string> { return Object.fromEntries(this.items); }
}

afterEach(() => {
  localStorage.clear();
});

describe('B1: a folio: or folio. key is moved to its sotai form', () => {
  const OLD: Record<string, string> = {
    'folio:lang': 'ru',
    'folio:theme': 'dark',
    'folio:sidebar-width': '312',
    'folio:expanded:legal': '["a","b"]',
    'folio:tableScroll:p-7': '[1,2]',
    'folio:recents': '["p-1","p-2"]',
    'folio:graph:legal': '{"depth":2}',
    'folio:assistant:conversationId': 'c-91',
    'folio.editor.mode': 'source',
    'folio.editor.toolbar.hinted': '1',
    'folio.board.mode': 'view',
    'folio.board.viewport:board-9': '{"x":10,"y":20,"zoom":1.5}',
  };

  it('moves every key with its value and leaves no old key behind', () => {
    for (const [key, value] of Object.entries(OLD)) localStorage.setItem(key, value);
    moveLegacyStorage(localStorage);
    const expected = Object.fromEntries(Object.entries(OLD).map(([key, value]) => [key.replace(/^folio([:.])/, 'sotai$1'), value]));
    const actual = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) as string).map((key) => [key, localStorage.getItem(key)]));
    expect(actual).toEqual(expected);
  });

  it('can run twice without changing anything', () => {
    localStorage.setItem('folio:lang', 'ru');
    moveLegacyStorage(localStorage);
    moveLegacyStorage(localStorage);
    expect(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))).toEqual(['sotai:lang']);
    expect(localStorage.getItem('sotai:lang')).toBe('ru');
  });
});

describe('B2: an existing sotai value is not overwritten', () => {
  it('keeps the sotai value when the old key holds another one', () => {
    localStorage.setItem('folio:lang', 'ru');
    localStorage.setItem('sotai:lang', 'en');
    localStorage.setItem('folio.editor.mode', 'source');
    localStorage.setItem('sotai.editor.mode', 'wysiwyg');
    localStorage.setItem('folio:theme', 'dark');
    moveLegacyStorage(localStorage);
    expect(localStorage.getItem('sotai:lang')).toBe('en');
    expect(localStorage.getItem('sotai.editor.mode')).toBe('wysiwyg');
    expect(localStorage.getItem('sotai:theme'), 'a key with no sotai twin still moves').toBe('dark');
  });
});

describe('B3: a key with another prefix does not change', () => {
  it('leaves other keys and copies nothing from them', () => {
    const other: Record<string, string> = {
      'sotai:lang': 'en',
      'i18nextLng': 'ru',
      'sotai.editor.mode': 'wysiwyg',
      'portfolio:view': 'grid',
      'xfolio:lang': 'ru',
      'other:folio:lang': 'ru',
      'folio-offline': 'kept',
      'folio_pat_cache': 'kept',
      'foliolang': 'kept',
      'FOLIO:lang': 'kept',
      'effect-folio:state': 'kept',
    };

    for (const [key, value] of Object.entries(other)) localStorage.setItem(key, value);
    moveLegacyStorage(localStorage);
    const actual = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) as string).map((key) => [key, localStorage.getItem(key)]));
    expect(actual).toEqual(other);
  });
});

describe('B4: a storage that throws does not crash the app start', () => {
  const denied = (): never => { throw new DOMException('The operation is insecure.', 'SecurityError'); };

  const refusing: Storage = { get length(): number { return denied(); }, key: denied, getItem: denied, setItem: denied, removeItem: denied, clear: denied };

  it('returns without throwing when every call throws', () => {
    expect(() => moveLegacyStorage(refusing)).not.toThrow();
  });

  it('keeps the old value when its new key cannot be written', () => {
    const storage = new MemoryStorage();
    storage.setItem('folio:expanded:legal', '["a"]');
    storage.failSet = (key) => key === 'sotai:expanded:legal';
    expect(() => moveLegacyStorage(storage)).not.toThrow();
    expect(storage.getItem('folio:expanded:legal'), 'the old value is kept when the new key cannot be written').toBe('["a"]');
  });
});

describe('B5: a saved form or table draft is not lost', () => {
  const FORM_DRAFT = JSON.stringify({ v: 1, savedAt: Date.now(), data: { Company: 'Acme GmbH', Employees: 40 } });
  const BUILDER_DRAFT = JSON.stringify({ v: 1, savedAt: Date.now(), data: { title: 'Lead intake', fields: ['Company'] } });

  const view: TableView = { id: 'all', name: 'All deals', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' };
  const TABLE_DRAFT = JSON.stringify({ columns: { hidden: ['stage'], order: [], width: {} }, sort: [{ column: 'name', dir: 'asc' }], filter: { op: 'and', rules: [] }, rowHeight: 'tall', frozen: 1 });

  it('lets the new reader find the answers of a form, the draft of the form builder and the draft of a table view', () => {
    localStorage.setItem('folio:form-answers:guest-token-77:form-12', FORM_DRAFT);
    localStorage.setItem('folio:form-builder-draft:user-5:page-3', BUILDER_DRAFT);
    localStorage.setItem('folio:table-draft:page-8:all', TABLE_DRAFT);

    moveLegacyStorage(localStorage);

    expect(readDraft(answersDraftKey('form-12', 'guest-token-77'))?.data).toEqual({ Company: 'Acme GmbH', Employees: 40 });
    expect(readDraft(builderDraftKey('page-3', 'user-5'))?.data).toEqual({ title: 'Lead intake', fields: ['Company'] });
    const table = loadDraft('page-8', view);
    expect(table?.rowHeight).toBe('tall');
    expect(table?.columns.hidden).toEqual(['stage']);
    expect(table?.sort).toEqual([{ column: 'name', dir: 'asc' }]);
    expect(localStorage.getItem(draftKey('page-8', 'all'))).toBe(TABLE_DRAFT);
  });
});
