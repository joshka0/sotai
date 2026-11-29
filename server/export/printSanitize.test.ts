import { describe, expect, it } from 'vitest';
import { markdownToHtml } from './print.js';
import { printContentSecurityPolicy, sanitizePrintHtml } from './printSanitize.js';

/** AF21 PR1: stored content that tried to run script in the print document. */
const PAYLOADS = [
  '<a href="javascript:alert(1)">a</a>',
  '<a href="JaVaScRiPt:alert(1)">a</a>',
  '<a href="&#106;avascript:alert(1)">a</a>',
  '<a href="&#x6A;&#x61;vascript&colon;alert(1)">a</a>',
  '<a href="java\tscript:alert(1)">a</a>',
  '<a href="java\nscript:alert(1)">a</a>',
  '<a href=" javascript:alert(1)">a</a>',
  '<a href="vbscript:msgbox(1)">a</a>',
  '<a href="data:text/html,<script>alert(1)</script>">a</a>',
  '<a href="data:image/png;base64,AAAA">a</a>',
  '<form action="javascript:alert(1)"><button>go</button></form>',
  '<form><button formaction="javascript:alert(1)">go</button><input type="submit" formaction="javascript:alert(1)"></form>',
  '<input type="image" src="x" formaction="javascript:alert(1)">',
  '<form><input type="submit" formaction="data:text/html,<script>alert(1)</script>"><button formaction="vbscript:msgbox(1)">go</button></form>',
  '<img src="javascript:alert(1)">',
  '<img src="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">',
  '<img src=x onerror=alert(1)>',
  '<img src="x"onerror="alert(1)">',
  '<img/src="x"/onerror="alert(1)">',
  '<img src="x"\nonerror="alert(1)">',
  '<div ONMOUSEOVER="alert(1)">hover</div>',
  '<p title="x" onclick=\'alert(1)\'>click</p>',
  '<script>alert(1)</script>',
  '<script src="https://evil.example/x.js"></script>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<object data="javascript:alert(1)"></object>',
  '<object data="data:text/html,<script>alert(1)</script>"></object>',
  '<embed src="javascript:alert(1)">',
  '<base href="javascript:alert(1)//">',
  '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  '<link rel="import" href="data:text/html,<script>alert(1)</script>">',
  '<svg onload="alert(1)"><rect/></svg>',
  '<svg><script>alert(1)</script></svg>',
  '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>',
  '<svg><set attributeName="onmouseover" to="alert(1)"/></svg>',
  '<svg><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>',
  '<svg><use href="data:image/svg+xml,<svg id=x><script>alert(1)</script></svg>#x"/></svg>',
  '<svg><image href="javascript:alert(1)"/></svg>',
  '<math><maction actiontype="statusline" xlink:href="javascript:alert(1)">x</maction></math>',
  '<math href="javascript:alert(1)"><mi>x</mi></math>',
  '<details open ontoggle="alert(1)"><summary>s</summary></details>',
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  '<template><img src=x onerror=alert(1)></template>',
  '<!--><img src=x onerror=alert(1)>-->',
];

/** Every start tag of the output with its attributes; escaped text never matches. */
function tags(html: string): Array<{ name: string; attributes: Array<[string, string]> }> {
  return [...html.matchAll(/<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>/g)].map((m) => ({
    name: m[1].toLowerCase(),
    attributes: [...m[2].matchAll(/\s+([^\s=>/]+)(?:="([^"]*)")?/g)].map((a) => [a[1].toLowerCase(), a[2] ?? '']),
  }));
}

const FORBIDDEN_TAGS = new Set([
  'script', 'iframe', 'object', 'embed', 'base', 'meta', 'link', 'form', 'button', 'animate', 'set', 'foreignobject', 'math', 'maction', 'template', 'noscript',
]);

function expectInert(html: string): void {
  for (const tag of tags(html)) {
    expect(FORBIDDEN_TAGS.has(tag.name), `<${tag.name}> in ${html}`).toBe(false);

    for (const [name, value] of tag.attributes) {
      expect(name.startsWith('on'), `${name} in ${html}`).toBe(false);
      expect(['formaction', 'action', 'srcdoc', 'data'].includes(name), `${name} in ${html}`).toBe(false);
      const url = value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
      expect(/^(?:javascript|vbscript):/.test(url), `${name}=${value}`).toBe(false);

      if (url.startsWith('data:')) {
        expect(['img', 'image'].includes(tag.name) && /^data:image\//.test(url), `${name}=${value} on <${tag.name}>`).toBe(true);
      }
    }
  }
}

describe('sanitizePrintHtml (AF21)', () => {
  it.each(PAYLOADS)('leaves nothing executable: %s', async (payload) => {
    expectInert(await sanitizePrintHtml(payload));
    // The same payload as raw HTML in a page body, through the markdown renderer first.
    expectInert(await sanitizePrintHtml(await markdownToHtml(`# T\n\n${payload}\n\ntext\n`)));
  });

  it('keeps what the print document is made of', async () => {
    const markdown = [
      '# Title',
      '- [x] done',
      '| a | b |\n|---|---|\n| 1 | 2 |',
      '```ts\nconst a = 1;\n```',
      '[web](https://example.com) [plain](http://example.com) [mail](mailto:team@example.com) [frag](#title) [rel](other/page.md)',
      'Note[^1]\n\n[^1]: The footnote.',
      '==mark== ++under++',
      '<img src="data:image/png;base64,iVBORw0KGgo=" alt="pixel" style="width:20px">',
    ].join('\n\n');

    const out = await sanitizePrintHtml(await markdownToHtml(markdown));
    expect(out).toContain('<h1>Title</h1>');
    expect(out).toMatch(/<input type="checkbox" checked disabled>|<input checked disabled type="checkbox">/);
    expect(out).toContain('<table>');
    expect(out).toContain('<code class="language-ts">');

    for (const href of ['https://example.com', 'http://example.com', 'mailto:team@example.com', '#title', 'other/page.md']) {
      expect(out).toContain(`href="${href}"`);
    }

    expect(out).toContain('id="user-content-fn-1"');
    expect(out).toContain('href="#user-content-fn-1"');
    expect(out).toContain('<mark');
    expect(out).toContain('<ins>under</ins>');
    expect(out).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(out).toContain('style="width:20px"');
  });

  it('keeps board and diagram SVG drawable', async () => {
    const board =
      '<figure class="sotai-board"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 40 20">' +
      '<defs><style>@font-face{font-family:A;src:url(data:font/woff2;base64,AAAA)}</style><marker id="m" refX="1" orient="auto"><path d="M0 0L1 1"/></marker></defs>' +
      '<g transform="translate(1 1)"><rect x="0" y="0" width="40" height="20" fill="#eee" stroke-width="2"/>' +
      '<path d="M0 0L4 4" marker-end="url(#m)"/><text text-anchor="middle" font-family="A">hello board</text>' +
      '<image href="data:image/png;base64,AAAA" width="4" height="4"/><use xlink:href="#m"/></g></svg>' +
      '<figcaption>cap</figcaption></figure>';

    const out = await sanitizePrintHtml(board);

    for (const piece of ['viewBox="0 0 40 20"', '<style>@font-face', 'marker-end="url(#m)"', 'id="m"', 'text-anchor="middle"', 'hello board',
      'href="data:image/png;base64,AAAA"', 'xlink:href="#m"', 'stroke-width="2"', '<figcaption>cap</figcaption>']) {
      expect(out).toContain(piece);
    }

    const diagram = await sanitizePrintHtml(await markdownToHtml('```mermaid\nflowchart LR\n A[Start] --> B[End]\n```'));
    expect(diagram).toContain('<div class="sotai-diagram"><svg');
    expect(diagram).toContain('Start');
    expect(diagram).toMatch(/<path [^>]*d="/);
  });

  it('the response policy forbids script and allows remote images only when the deployment does', () => {
    expect(printContentSecurityPolicy(false)).toContain("script-src 'none'");
    expect(printContentSecurityPolicy(false)).toContain('img-src data:;');
    expect(printContentSecurityPolicy(true)).toContain('img-src data: https: http:;');
  });
});
