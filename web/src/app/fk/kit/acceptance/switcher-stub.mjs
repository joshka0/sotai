// Network and page helpers for the switcher browser checks: a stubbed API that records every call, and the host page's probes.
import { equal } from './runner.mjs';

export const SPACES = [{ slug: 'demo', name: 'Demo Wiki', pageCount: 12, myRole: 'editor' }, { slug: 'ops', name: 'Operations Handbook', pageCount: 40, myRole: 'viewer' }];

export const SAVED = [{ id: 's1', name: 'Ops runbooks', query: 'tag:runbook', space: 'ops', createdAt: '2026-10-01T00:00:00.000Z' }];

export const RECENTS = [
  { space: 'ops', id: 'r9', title: 'Old runbook', visitedAt: '2026-10-30T10:00:00.000Z' },
  { space: 'demo', id: 'r1', title: 'Team roster', visitedAt: '2026-10-29T10:00:00.000Z' },
  { space: 'demo', id: 'gone', title: 'Deleted page', visitedAt: '2026-10-28T10:00:00.000Z' },
];

export const hit = (over = {}) => ({ id: 'h1', space: 'demo', path: 'a.md', title: 'Zebra notes', snippet: 'About zebras', kind: 'doc', tags: [], ...over });

export const HOST = (query = '') => `/kit-switcher.html${query}`;

/**
 * Routes /api/** to a stub. `options`: hits(q, space) -> hit list, delays { query: ms }, searchStatus, valid (validate-recents answer),
 * validateStatus, validateDelay, saved, deleteStatus. `page.stub.calls` lists every call as { method, path, body }.
 */
export function stubbed(options = {}) {
  return async page => {
    const calls = [];
    page.stub = { calls, saved: [...(options.saved ?? SAVED)] };
    await page.addInitScript(recents => { try { localStorage.setItem('sotai:recents', JSON.stringify(recents)); } catch {} }, options.recents ?? RECENTS);
    await page.route('**/api/**', async route => {
      const request = route.request(); const url = new URL(request.url()); const method = request.method();
      const body = request.postData() ? JSON.parse(request.postData()) : undefined;
      const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
      calls.push({ method, path: decodeURIComponent(`${url.pathname}${url.search}`), body });

      if (url.pathname === '/api/spaces') return json({ spaces: options.spaces ?? SPACES, firstRun: false });

      if (url.pathname === '/api/me/saved-searches' && method === 'GET') return json({ searches: page.stub.saved });

      if (url.pathname === '/api/me/saved-searches' && method === 'POST') return json({ id: 's9', ...body, createdAt: '2026-10-14T00:00:00.000Z' });

      if (url.pathname.startsWith('/api/me/saved-searches/') && method === 'DELETE') {
        if ((options.deleteStatus ?? 204) !== 204) return json({ error: 'refused' }, options.deleteStatus);
        page.stub.saved = page.stub.saved.filter(search => `/api/me/saved-searches/${search.id}` !== url.pathname);

        return route.fulfill({ status: 204 });
      }

      if (url.pathname === '/api/pages/validate-recents') {
        if (options.validateDelay) await new Promise(resolve => setTimeout(resolve, options.validateDelay));

        if ((options.validateStatus ?? 200) !== 200) return json({ error: 'down' }, options.validateStatus);

        return json({ valid: options.valid ?? ['ops:r9', 'demo:r1'] });
      }

      if (url.pathname === '/api/search') {
        const q = url.searchParams.get('q') ?? ''; const space = url.searchParams.get('space') ?? '';
        const delay = options.delays?.[q];

        if (delay) await new Promise(resolve => setTimeout(resolve, delay));

        if (options.searchStatus) return json({ error: 'down' }, options.searchStatus);

        return json({ hits: (options.hits ?? (() => [hit()]))(q, space) });
      }

      return json({ error: 'not found' }, 404);
    });
  };
}

export const searches = page => page.stub.calls.filter(call => call.path.startsWith('/api/search')).map(call => call.path);

export const box = page => page.getByRole('combobox', { name: 'Page name or an action…' });

export const palette = page => page.locator('.kit-command');

export const rows = page => palette(page).getByRole('option');

export const rowNamed = (page, name) => palette(page).getByRole('option', { name });

export const probe = (page, key) => page.evaluate(k => window.__probe[k], key);

export const outs = page => page.locator('output[data-readout="outs"]').innerText();

export async function openSwitcher(page, id = '#open') {
  await page.locator(id).waitFor({ timeout: 90000 });
  await page.locator(id).click();
  await palette(page).waitFor({ timeout: 10000 });
  await page.waitForTimeout(450);
}

export const focusedIsBox = page => box(page).evaluate(element => element === document.activeElement);

export const expectOpen = async (page, open, what) => equal(await palette(page).count(), open ? 1 : 0, what);
