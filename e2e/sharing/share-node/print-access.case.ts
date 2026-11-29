// AF21 PR5 and PR6: who may read the print document does not change, tickets stay single-use and short-lived,
// public site exports answer as before, and the server change is the same on both builds.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { printWorld, storedPage, ticketRoute } from './printFixture.ts';

const BODY = '# Access\n\nBefore\n\nAccess body text.\n\nAfter\n';

/** Status and error text of an answer, the part a caller can tell apart. */
const answer = (wire: { status: number; body: any; text: string }) => ({ status: wire.status, error: wire.body?.error ?? (wire.body ? null : wire.text.slice(0, 80)) });

describe('AF21 print access', () => {
  it('PR5 an anonymous GET of the print route answers 401, also for a page of a published space and with ?ticket=1', async () => {
    const { w } = await printWorld();
    const space = await w.space(w.admin, 'Print public space');
    const page = await storedPage(w, space, 'Print public', BODY);
    const publish = await w.http(`/api/nodes/${space}/publication`, 'PUT', undefined, w.as(w.admin));

    if (publish.status !== 200) throw new Error(`fixture publish: HTTP ${publish.status} ${publish.text.slice(0, 200)}`);
    const plain = await w.http(`/api/pages/${page.id}/print`);
    const ticket = await w.http(`/api/pages/${page.id}/print?ticket=1`);
    console.log('PR5 anonymous MEASURED', JSON.stringify({ plain: answer(plain), ticket: answer(ticket) }));
    expect(plain.status).toBe(401);
    expect(ticket.status).toBe(401);
    expect(plain.text).not.toContain('Access body text');
  }, 120_000);

  it('PR5 a non-reader gets the same answer as before the fix: outside the space, and a space viewer on a restricted page', async () => {
    const { w, space, viewer } = await printWorld();
    const outsider = await w.person('PrintOutsider');
    const open = await storedPage(w, space, 'Print open', BODY);
    const restricted = await storedPage(w, space, 'Print restricted', BODY);
    await w.restrict(restricted.id);
    // An authorised caller reaches the same route first.
    const reader = await w.http(`/api/pages/${open.id}/print`, 'GET', undefined, w.as(viewer));
    expect(reader.status, 'a reader gets the document').toBe(200);

    const measured = {
      outsider: answer(await w.http(`/api/pages/${open.id}/print`, 'GET', undefined, w.as(outsider))),
      outsiderTicket: answer(await w.http(`/api/pages/${open.id}/print?ticket=1`, 'GET', undefined, w.as(outsider))),
      restricted: answer(await w.http(`/api/pages/${restricted.id}/print`, 'GET', undefined, w.as(viewer))),
      restrictedTicket: answer(await w.http(`/api/pages/${restricted.id}/print?ticket=1`, 'GET', undefined, w.as(viewer))),
    };

    console.log('PR5 non-reader MEASURED', JSON.stringify(measured));
    // Measured on the pre-fix baseline 9cbc6514.
    expect(measured).toEqual({
      outsider: { status: 404, error: 'not found' },
      outsiderTicket: { status: 404, error: 'not found' },
      restricted: { status: 404, error: 'not found' },
      restrictedTicket: { status: 404, error: 'not found' },
    });
  }, 120_000);

  it('PR5 a print ticket is single-use and expires within 60 seconds', async () => {
    const { w, space, viewer } = await printWorld();
    const page = await storedPage(w, space, 'Print ticket', BODY);
    const minted = await w.http(`/api/pages/${page.id}/print?ticket=1`, 'GET', undefined, w.as(viewer));
    expect(minted.status).toBe(200);
    expect(minted.body?.expiresInSeconds).toBeGreaterThan(0);
    expect(minted.body?.expiresInSeconds).toBeLessThanOrEqual(60);
    const url = new URL(minted.body.url);
    expect(url.origin, 'the ticket URL is on the docs origin').toBe(w.base);
    const first = await w.http(url.pathname);
    const second = await w.http(url.pathname);
    const forged = await w.http(`/api/export/print/${'0'.repeat(48)}`);
    const unused = await ticketRoute(w, page.id, viewer)();
    await new Promise((r) => setTimeout(r, 61_000));
    const late = await w.http(new URL(unused).pathname);
    console.log('PR5 ticket MEASURED', JSON.stringify({ expiresInSeconds: minted.body.expiresInSeconds, first: first.status, second: answer(second), forged: answer(forged), late: answer(late) }));
    expect(first.status).toBe(200);
    expect(first.text).toContain('Access body text');
    expect(second.status, 'second use').toBe(404);
    expect(forged.status, 'unknown ticket').toBe(404);
    expect(late.status, 'unused ticket after 61 s').toBe(404);
  }, 120_000);

  it('PR5 public site exports (md, pdf, docx) answer as before, and a restricted page stays unexported', async () => {
    const { w } = await printWorld();
    const space = await w.space(w.admin, 'Print site space');
    const page = await storedPage(w, space, 'Print site', BODY);
    const hidden = await storedPage(w, space, 'Print site hidden', BODY);
    await w.restrict(hidden.id);
    const publish = await w.http(`/api/nodes/${space}/publication`, 'PUT', undefined, w.as(w.admin));
    const settings = await w.http(`/api/spaces/${space}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: true, allowAssistant: false }, w.as(w.admin));

    if (publish.status !== 200 || settings.status !== 200) throw new Error(`fixture publish: HTTP ${publish.status}/${settings.status} ${settings.text.slice(0, 200)}`);

    const get = async (id: string, ext: string) => {
      const r = await fetch(`${w.base}/api/public/spaces/${space}/pages/${id}/export.${ext}`);
      const bytes = Buffer.from(await r.arrayBuffer());

      return { status: r.status, type: r.headers.get('content-type'), disposition: (r.headers.get('content-disposition') ?? '').split(';')[0], head: bytes.subarray(0, 5).toString('latin1'), hasText: bytes.toString('utf8').includes('Access body text') };
    };

    const measured = { md: await get(page.id, 'md'), pdf: await get(page.id, 'pdf'), docx: await get(page.id, 'docx'), hiddenMd: (await get(hidden.id, 'md')).status, hiddenPdf: (await get(hidden.id, 'pdf')).status };
    console.log('PR5 public exports MEASURED', JSON.stringify(measured));
    expect(measured.md).toMatchObject({ status: 200, type: 'text/markdown; charset=utf-8', disposition: 'attachment', hasText: true });
    expect(measured.pdf).toMatchObject({ status: 200, type: 'application/pdf', disposition: 'attachment', head: '%PDF-' });
    expect(measured.docx).toMatchObject({ status: 200, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', disposition: 'attachment' });
    expect(measured.docx.head.slice(0, 2)).toBe('PK');
    expect(measured.hiddenMd).toBe(404);
    expect(measured.hiddenPdf).toBe(404);
  }, 180_000);

  it('PR6 the server change is byte-identical across compared branches', () => {
    // PR6_COMPARE and PR6_MAIN name the fix commits of the two compared branches; PR6_COMPARE_BASE and PR6_MAIN_BASE
    // name their bases (PR6_REACT and PR6_REACT_BASE are accepted as older names). Without them every ref is HEAD,
    // which compares nothing and passes vacuously.
    const repo = path.resolve(import.meta.dirname, '../../..');
    const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const mainBase = process.env.PR6_MAIN_BASE ?? 'HEAD';
    const compareBase = process.env.PR6_COMPARE_BASE ?? process.env.PR6_REACT_BASE ?? mainBase;
    const compareHead = process.env.PR6_COMPARE ?? process.env.PR6_REACT ?? compareBase;
    const mainHead = process.env.PR6_MAIN ?? mainBase;

    const change = (base: string, head: string) => {
      try {
        const from = git('merge-base', base, head).trim();

        // Only content lines: the `index <blob>..<blob>` lines differ whenever the files around the change differ.
        return git('diff', '--no-color', '--no-ext-diff', from, head, '--', 'server').split('\n').filter((l) => !l.startsWith('index ')).join('\n');
      } catch (error) { throw new Error(`fixture PR6 git: ${(error as Error).message.split('\n')[0]}`); }
    };

    const compareDiff = change(compareBase, compareHead);
    const mainDiff = change(mainBase, mainHead);
    console.log('PR6 MEASURED', JSON.stringify({ compareHead, mainHead, compareLines: compareDiff.split('\n').length, mainLines: mainDiff.split('\n').length, compared: compareHead !== compareBase || mainHead !== mainBase }));
    expect(compareDiff, 'server diff on the compared branch equals the one on the main branch').toBe(mainDiff);
  });
});
