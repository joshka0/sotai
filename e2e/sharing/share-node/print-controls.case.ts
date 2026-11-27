// AF21 controls: the browser probe on a page of our own, so a green PR1/PR2 means "no script ran", never
// "the probe could not see script". No Sotai server is involved.
import { describe, expect, it } from 'vitest';
import { CONTRACT_CSP, CORPUS, FORM_JS, LIVE_IN_CHROMIUM, probe, rawDocument, servePage } from './printProbe.ts';

describe('AF21 print gate controls', () => {
  it('C1 the probe sees script on load, click, submit and hover when a page serves the corpus with no policy', async () => {
    const served = await servePage(rawDocument(CORPUS));

    try {
      const r = await probe(async () => served.url, { origin: new URL(served.url).origin });
      console.log('C1 MEASURED', JSON.stringify({ status: r.status, ranIds: r.ranIds, clicked: r.clicked, hovered: r.hovered, loads: r.loads }));

      if (r.status !== 200 || r.present.length !== CORPUS.length) throw new Error(`fixture control page: status ${r.status}, ${r.present.length} of ${CORPUS.length} payloads present`);
      expect(LIVE_IN_CHROMIUM.filter((id) => !r.ranIds.includes(id)), 'live payloads the probe did not see').toEqual([]);
      const phases = new Set(r.ran.map((x) => x.split('@')[1]));
      expect([...phases].sort(), 'phases with a detection').toEqual(['click', 'hover', 'load', 'submit']);
      expect(r.ran).toContain('e-hover@hover');
      expect(r.ran).toContain('u-js-href@click');
      expect(r.ran).toContain('u-form-action@submit');
      expect(r.ran).toContain('s-srcdoc@load');
    } finally { await served.close(); }
  }, 240_000);

  it('C2 under the PR3 policy only javascript: form submissions still run, and the probe still sees them', async () => {
    const served = await servePage(rawDocument(CORPUS), { 'Content-Security-Policy': CONTRACT_CSP, 'X-Content-Type-Options': 'nosniff' });

    try {
      const r = await probe(async () => served.url, { origin: new URL(served.url).origin });
      console.log('C2 MEASURED', JSON.stringify({ status: r.status, ran: r.ran }));

      if (r.status !== 200 || r.present.length !== CORPUS.length) throw new Error(`fixture control page: status ${r.status}, ${r.present.length} of ${CORPUS.length} payloads present`);
      // The policy alone stops every other vector; a javascript: form action is not stopped by it in Chromium,
      // so PR1 needs the server to remove such URLs too. If a later Chromium blocks them, the list shrinks: still green.
      expect(r.ranIds.filter((id) => !FORM_JS.includes(id)), 'payloads that ran under the policy').toEqual([]);
    } finally { await served.close(); }
  }, 240_000);
});
