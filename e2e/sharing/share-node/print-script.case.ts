// AF21 PR1-PR3: stored page content must not run script in the print document on the docs origin, through the
// page route or the single-use ticket URL, and both answers carry a script-blocking policy.
import { describe, expect, it } from 'vitest';
import { printWorld, pageRoute, storedPage, ticketRoute } from './printFixture.ts';
import { CORPUS, MARKDOWN_LINKS, cspGaps, markdownBody, probe, type Family, type Payload } from './printProbe.ts';

const FAMILIES: Array<{ family: Family; label: string; payloads: Payload[] }> = [
  { family: 'url', label: 'javascript:, vbscript: and data: URLs (href, action, formaction, src, data; case, entities, tabs, newlines; markdown links)', payloads: [...CORPUS.filter((p) => p.family === 'url'), ...MARKDOWN_LINKS] },
  { family: 'event', label: 'event attributes in every spelling (after a quote, a slash, a newline, a tab; any case; unquoted)', payloads: CORPUS.filter((p) => p.family === 'event') },
  { family: 'element', label: '<script>, <iframe srcdoc>, <object>, <embed>, <noscript> mutation', payloads: CORPUS.filter((p) => p.family === 'element') },
  { family: 'svg-math', label: 'SVG and MathML vectors', payloads: CORPUS.filter((p) => p.family === 'svg-math') },
];

async function runFamily(route: 'page' | 'ticket', payloads: Payload[], family: string) {
  const { w, space, viewer } = await printWorld();
  const page = await storedPage(w, space, `Print ${family}`, markdownBody(payloads, `Print ${family}`));
  const open = route === 'page' ? pageRoute(w, page.id) : ticketRoute(w, page.id, viewer);
  const r = await probe(open, { cookie: route === 'page' ? viewer.cookie : undefined, origin: w.base });
  console.log(`${route === 'page' ? 'PR1' : 'PR2'} ${family} MEASURED`, JSON.stringify({ status: r.status, csp: r.headers['content-security-policy'] ?? null, ran: r.ran, present: r.present.length, of: payloads.length, loads: r.loads, clicked: r.clicked, hovered: r.hovered }));
  // The document must still be served to its reader: a refusal would hide script without fixing anything (PR4/PR5 cover the rest).
  expect(r.status, 'the print answer').toBe(200);
  expect(r.bodyText, 'the print document carries the page body').toContain('Before');
  expect(r.ran, 'payloads that ran script (<id>@<phase>)').toEqual([]);
  expect(r.dialogs, 'dialogs opened').toBe(0);
}

describe('AF21 print route script', () => {
  for (const f of FAMILIES) {
    it(`PR1 GET /api/pages/:id/print runs no script: ${f.label}`, () => runFamily('page', f.payloads, f.family), 300_000);
  }

  for (const f of FAMILIES) {
    it(`PR2 GET /api/export/print/:ticket runs no script: ${f.label}`, () => runFamily('ticket', f.payloads, f.family), 300_000);
  }

  it('PR3 both print answers carry a CSP that forbids script, object-src, base-uri, form-action none, frame-ancestors self, and nosniff', async () => {
    const { w, space, viewer } = await printWorld();
    const page = await storedPage(w, space, 'Print headers', '# Headers\n\nBefore\n\nplain text\n\nAfter\n');
    const direct = await fetch(`${w.base}/api/pages/${page.id}/print`, { headers: { Cookie: viewer.cookie } });
    const ticketUrl = await ticketRoute(w, page.id, viewer)();
    const viaTicket = await fetch(ticketUrl);
    const headersOf = (r: Response) => Object.fromEntries([...r.headers.entries()].map(([k, v]) => [k.toLowerCase(), v]));

    const measured = {
      page: { status: direct.status, type: direct.headers.get('content-type'), csp: direct.headers.get('content-security-policy'), nosniff: direct.headers.get('x-content-type-options'), gaps: cspGaps(headersOf(direct)) },
      ticket: { status: viaTicket.status, type: viaTicket.headers.get('content-type'), csp: viaTicket.headers.get('content-security-policy'), nosniff: viaTicket.headers.get('x-content-type-options'), gaps: cspGaps(headersOf(viaTicket)) },
    };

    console.log('PR3 MEASURED', JSON.stringify(measured));
    expect(measured.page.status).toBe(200);
    expect(measured.ticket.status).toBe(200);
    expect(measured.page.gaps, 'page route header gaps').toEqual([]);
    expect(measured.ticket.gaps, 'ticket route header gaps').toEqual([]);
  }, 120_000);
});
