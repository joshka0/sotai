// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { moveLegacyStorage } from './legacyStorage';

const keys = [
  'folio:principal',
  'folio:session-retired',
  'folio:recents',
  'folio:sidebar-collapsed',
  'folio:sidebar-width',
  'folio:stale-chunk-reloads',
  'folio:theme',
  'folio:width',
  'folio:timer-muted',
  'folio:last-space',
  'folio:assistant-open',
  'folio:assistant:conversationId',
  'folio.editor.identity',
  'folio:form-builder-draft:owner-a:page-1',
  'folio:form-answers:guest-1:form-1',
  'folio:table-draft:page-1:all',
];

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it.each(['local', 'session'])('B6: preserves current-main %s storage values, including existing new values', (kind) => {
  const storage = kind === 'local' ? localStorage : sessionStorage;

  for (const key of keys) storage.setItem(key, `saved:${key}`);
  storage.setItem('sotai:sidebar-width', '412');
  storage.setItem('unrelated:key', 'keep');
  moveLegacyStorage(storage);

  for (const key of keys) {
    const current = `sotai${key.slice(5)}`;
    expect(storage.getItem(current), key).toBe(key === 'folio:sidebar-width' ? '412' : `saved:${key}`);
  }

  expect(storage.getItem('unrelated:key')).toBe('keep');
});

it('B6: a failed destination write leaves that source intact and does not stop other keys', () => {
  const values = new Map([
    ['folio:recents', '["page-1"]'],
    ['folio:theme', 'dark'],
  ]);

  const operations: string[] = [];

  const storage: Storage = {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      operations.push(`write:${key}`);

      if (key === 'sotai:recents') throw new DOMException('Full', 'QuotaExceededError');
      values.set(key, value);
    },
    removeItem(key) {
      operations.push(`delete:${key}`);
      values.delete(key);
    },
    clear() {
      values.clear();
    },
  };

  expect(() => moveLegacyStorage(storage)).not.toThrow();
  expect(values.get('folio:recents')).toBe('["page-1"]');
  expect(operations).not.toContain('delete:folio:recents');
  expect(values.get('sotai:theme')).toBe('dark');
  expect(operations.indexOf('write:sotai:theme')).toBeLessThan(operations.indexOf('delete:folio:theme'));
});
