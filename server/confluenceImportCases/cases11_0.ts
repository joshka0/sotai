import { expect, it } from "vitest";
import { md } from './fixture11.js';






export function cases11_0():void {


  it('turns <u>, <ins> and an underline-styled span into ++…++', () => {
    expect(md('<p>a <u>under</u> b</p>')).toBe('a ++under++ b');
    expect(md('<p>a <ins>under</ins> b</p>')).toBe('a ++under++ b');
    expect(md('<p>a <span style="text-decoration: underline;">under</span> b</p>')).toBe('a ++under++ b');
  });


  it('nests with bold by the DOM, in either order — the two never cross', () => {
    expect(md('<p><u><strong>Ongoing Goal #1</strong></u> rest</p>')).toBe('++**Ongoing Goal #1**++ rest');
    expect(md('<p><strong><u>Growth Goal #2</u></strong>. rest</p>')).toBe('**++Growth Goal #2++**. rest');
    expect(md('<p><strong>bold <u>both</u> bold</strong></p>')).toBe('**bold ++both++ bold**');
  });


  it('keeps padding outside the markers', () => {
    expect(md('<p>a<u> pad </u>b</p>')).toBe('a ++pad++ b');
  });


  it('says nothing for an empty or block-wide underline', () => {
    expect(md('<p>a<u> </u>b</p>')).toBe('a b');
    expect(md('<u><p>one</p><p>two</p></u>')).not.toContain('++');
  });


  it('works inside a table cell', () => {
    const out = md('<table><thead><tr><th>A</th></tr></thead><tbody><tr><td><u>x</u></td></tr></tbody></table>');
    expect(out).toContain('| ++x++ |');
  });
}
