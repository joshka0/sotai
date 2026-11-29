import { describe, expect, it } from 'vitest';
import { sotaiLinkKey, sotaiLinkNavPath, parseSotaiLink } from './sotaiLinks';

const ORIGIN = 'https://sotai.example.com';

describe('parseSotaiLink', () => {
  it('detects an absolute page URL — exactly what "Copy link" produces', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/team-sales/p/01M320X0C31RCCZN6HYD6YQ7J0`, ORIGIN)).toEqual({
      space: 'team-sales',
      kind: 'page',
      id: '01M320X0C31RCCZN6HYD6YQ7J0',
    });
  });

  it('detects an absolute folder URL', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/team-sales/d/architecture/notes`, ORIGIN)).toEqual({
      space: 'team-sales',
      kind: 'dir',
      path: 'architecture/notes',
    });
  });

  it('detects an absolute bare-space (home) URL', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/team-sales`, ORIGIN)).toEqual({ space: 'team-sales', kind: 'space' });
  });

  it('detects the same three shapes root-relative, with no origin needed', () => {
    expect(parseSotaiLink('/s/eng/p/abc', undefined)).toEqual({ space: 'eng', kind: 'page', id: 'abc' });
    expect(parseSotaiLink('/s/eng/d/docs', undefined)).toEqual({ space: 'eng', kind: 'dir', path: 'docs' });
    expect(parseSotaiLink('/s/eng', undefined)).toEqual({ space: 'eng', kind: 'space' });
  });

  it('leaves a foreign URL (any other origin) completely untouched', () => {
    expect(parseSotaiLink('https://example.com/s/eng/p/abc', ORIGIN)).toBeNull();
    expect(parseSotaiLink('https://evil.example/', ORIGIN)).toBeNull();
  });

  it('ignores an absolute URL when there is no origin to compare it against', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/eng/p/abc`, undefined)).toBeNull();
  });

  it('strips a trailing slash and a query/hash', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/eng/p/abc/`, ORIGIN)).toEqual({ space: 'eng', kind: 'page', id: 'abc' });
    expect(parseSotaiLink(`${ORIGIN}/s/eng/p/abc?x=1#y`, ORIGIN)).toEqual({ space: 'eng', kind: 'page', id: 'abc' });
  });

  it('decodes percent-encoded space/id/path segments', () => {
    expect(parseSotaiLink(`${ORIGIN}/s/my%20space/p/abc`, ORIGIN)).toEqual({ space: 'my space', kind: 'page', id: 'abc' });
  });

  it('is null for a plain external link, a relative link, and a bare anchor', () => {
    expect(parseSotaiLink('https://example.com/', ORIGIN)).toBeNull();
    expect(parseSotaiLink('../other.md', ORIGIN)).toBeNull();
    expect(parseSotaiLink('#section', ORIGIN)).toBeNull();
  });

  it('is null for an app route this instance has but isn\'t a page link (e.g. /admin/access)', () => {
    expect(parseSotaiLink(`${ORIGIN}/admin/access`, ORIGIN)).toBeNull();
    expect(parseSotaiLink('/trash', undefined)).toBeNull();
  });
});

describe('sotaiLinkKey / sotaiLinkNavPath', () => {
  it('gives each kind a distinct, stable key', () => {
    expect(sotaiLinkKey({ space: 's', kind: 'page', id: 'a' })).toBe('page:s:a');
    expect(sotaiLinkKey({ space: 's', kind: 'dir', path: 'a/b' })).toBe('dir:s:a/b');
    expect(sotaiLinkKey({ space: 's', kind: 'space' })).toBe('space:s');
  });

  it('rebuilds the exact app route for each kind', () => {
    expect(sotaiLinkNavPath({ space: 's', kind: 'page', id: 'a' })).toBe('/s/s/p/a');
    expect(sotaiLinkNavPath({ space: 's', kind: 'dir', path: 'a/b' })).toBe('/s/s/d/a/b');
    expect(sotaiLinkNavPath({ space: 's', kind: 'space' })).toBe('/s/s');
  });
});
