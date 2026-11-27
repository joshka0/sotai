// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

const render = vi.hoisted(() => vi.fn());

vi.mock('react-dom/client', () => ({ createRoot: () => ({ render }) }));

vi.mock('./app/App', () => ({ App: () => null }));

vi.mock('./i18n', () => ({ initI18n: () => Promise.resolve(), captureLanguageChoiceRevision: () => 0 }));

vi.mock('./analytics', () => ({ captureHandoff: () => {} }));

vi.mock('./app/stale-chunk', () => ({ installStaleChunkListener: () => {} }));

it('mounts the app and its connection-error UI without waiting for the theme endpoint', async () => {
  document.body.innerHTML = '<div id="root"></div>';
  vi.stubGlobal('fetch', () => new Promise<Response>(() => {}));

  try {
    await import('./main');
    await Promise.resolve();
    expect(render).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});
