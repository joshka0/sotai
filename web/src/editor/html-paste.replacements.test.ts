// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { convertClipboardHtml } from './html-paste';

describe('clipboard table replacement data', () => {
  it('keeps dollar operators in table cells instead of expanding the placeholder', () => {
    const result = convertClipboardHtml('<p>Before</p><table><tr><th>Value</th></tr><tr><td>Literal $&amp; and $$</td></tr></table><p>After</p>');
    expect(result?.markdown).toContain('| Literal $& and $$ |');
    expect(result?.markdown.match(/Before/g)).toHaveLength(1);
    expect(result?.markdown.match(/After/g)).toHaveLength(1);
  });
});
