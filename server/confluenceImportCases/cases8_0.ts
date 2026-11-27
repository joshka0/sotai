import { expect, it } from "vitest";
import { buildTurndownService, convertPageHtml, emoticonToText } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';







export function cases8_0():void {

  it('converts a Cloud atlassian-custom emoji whose fallback is its own shortcode', () => {
    expect(
      emoticonToText({ fallback: ':check_mark:', shortname: ':check_mark:', emojiId: 'atlassian-check_mark', alt: null, className: 'emoticon emoticon-tick' }),
    ).toBe('✅');
    expect(
      emoticonToText({ fallback: ':minus:', shortname: ':minus:', emojiId: 'atlassian-minus', alt: null, className: 'emoticon emoticon-minus' }),
    ).toBe('➖');
  });


  it('keeps a real unicode fallback as-is', () => {
    expect(emoticonToText({ fallback: '🚩', shortname: ':triangular_flag_on_post:', emojiId: '1f6a9', alt: null, className: 'emoticon emoticon-blue-star' })).toBe('🚩');
  });


  it('derives the emoji from hex codepoints when Server/DC gives no fallback (words-y alt must lose)', () => {
    expect(
      emoticonToText({ fallback: null, shortname: ':triangular_flag_on_post:', emojiId: '1f6a9', alt: 'triangular flag', className: 'emoticon emoticon-1f6a9' }),
    ).toBe('🚩');
    expect(emoticonToText({ fallback: null, shortname: null, emojiId: '1f441-fe0f', alt: 'eye', className: 'emoticon' })).toBe('👁️');
  });


  it('maps a legacy Server emoticon by its class when nothing else is present', () => {
    expect(emoticonToText({ fallback: null, shortname: null, emojiId: null, alt: '(thumbs up)', className: 'emoticon emoticon-thumbs-up' })).toBe('👍');
  });


  it('falls back to the shortcode text for a completely unknown emoji', () => {
    expect(emoticonToText({ fallback: ':mystery_thing:', shortname: ':mystery_thing:', emojiId: 'atlassian-mystery_thing', alt: null, className: 'emoticon' })).toBe(':mystery_thing:');
  });


  it('convertPageHtml end-to-end: cloud custom emoticon lands as emoji, not shortcode', () => {
    const td = buildTurndownService();
    const html = '<p>done <img class="emoticon emoticon-tick" data-emoji-id="atlassian-check_mark" data-emoji-shortname=":check_mark:" data-emoji-fallback=":check_mark:" src="/x.png"/> yes</p>';
    const md = convertPageHtml(td, html, NOOP_CTX);
    expect(md).toContain('done ✅ yes');
  });
}
