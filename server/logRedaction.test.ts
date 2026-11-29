/**
 * The request log never holds a bearer secret that travels in a URL: an
 * invite token, a share token (path or `?share=`), a guest token or an OAuth
 * callback code. Other URLs are logged as they are.
 */
import { describe, expect, it } from 'vitest';
import { redactRequestUrl } from './logRedaction.js';

const SHARE = 'Q2hhbmdlTWVfc2hhcmVfdG9rZW5fZXhhbXBsZV8wMDAw';

const INVITE = '0123456789abcdef0123456789abcdef';

describe('request log URL redaction', () => {
  it.each([
    [`/api/invite/${INVITE}`, '/api/invite/[redacted]'],
    [`/api/invite/${INVITE}/accept`, '/api/invite/[redacted]/accept'],
    [`/invite/${INVITE}`, '/invite/[redacted]'],
    [`/api/share/${SHARE}`, '/api/share/[redacted]'],
    [`/api/share/${SHARE}/links?page=01M5ZD7J48`, '/api/share/[redacted]/links?page=01M5ZD7J48'],
    [`/share/${SHARE}.md`, '/share/[redacted].md'],
    [`/share/${SHARE}/p/01M5ZD7J48`, '/share/[redacted]/p/01M5ZD7J48'],
    [`/files/acme/assets/a.png?share=${SHARE}`, '/files/acme/assets/a.png?share=[redacted]'],
    [`/collab?room=r&share=${SHARE}`, '/collab?room=r&share=[redacted]'],
    ['/api/auth/callback/entra?code=one-time&state=s', '/api/auth/callback/entra?[redacted]'],
    ['/api/public/assistant/runs/r/events?guestToken=g', '/api/public/assistant/runs/r/events?guestToken=[redacted]'],
  ])('%s', (url, logged) => {
    expect(redactRequestUrl(url)).toBe(logged);
  });

  it('keeps URLs that carry no secret', () => {
    for (const url of ['/api/pages/01M5ZD7J48', '/files/acme/share/notes.md', '/api/spaces/share-team/pages?q=invite']) {
      expect(redactRequestUrl(url)).toBe(url);
    }
  });
});
