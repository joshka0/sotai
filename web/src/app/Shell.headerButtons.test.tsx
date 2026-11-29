// @vitest-environment jsdom
/**
 * Repeated page publications must leave one History and Share action set.
 * The fixture runs the shipped native header, root update, metadata publisher
 * and retained React islands. Only Sidebar and the authenticated role are fixtures.
 */
import { TestRouteProvider } from './fk/root/testRoute';
import type { ReactNode } from 'react';
import { act } from 'react';
import { waitFor } from '@testing-library/react';
import { useContext, createContext } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import i18next from 'i18next';
import { ToastProvider } from './ui/Toast';
import { HeaderIslandsRetarget } from './fk/shell/retarget.steps';
import { useSetHeaderInfo } from './fk/shell/pageMetadata';
import './i18n/register';

// Round 10: header labels are i18next-driven now — pin the language so the
// aria-label selectors below (written against the English copy) match,
// rather than whatever language an earlier test file left switched on.
beforeAll(async () => {
  await i18next.changeLanguage('en');
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

vi.mock('./auth/AuthProvider', () => ({
  useSpaceRole: () => 'editor' as const,
  // Shell's subtree reaches useAuth(); a plain non-admin stand-in is all this test needs.
  useAuth: () => ({ user: { id: 'u1', name: 'Test User', email: 't@t.local', isAdmin: false, createdAt: '' }, memberships: { 'test-space': 'editor' }, logout: () => {}, loggingOut: false }),
}));

// Irrelevant to this bug and heavy (templates/git-status/member queries) —
// stubbed to isolate the header relay under test.
vi.mock('./sidebar/Sidebar', () => ({
  Sidebar: () => null,
}));

/**
 * Stands in for PageContent.tsx: the exact same
 * useSetHeaderInfo(data ? {...} : null) call, driven by a `pageId` prop the
 * test controls directly instead of a real useQuery. The query itself isn't
 * what's under suspicion — its loading -> data transition (pageId passing
 * through null on the way to a new value, exactly as PageContent's own
 * `data` does while react-query refetches for a new id) is, and this
 * reproduces that transition exactly, through the real hook.
 */
function FakePageContent({ pageId }: { pageId: string | null }) {
  useSetHeaderInfo(pageId ? { pageId, pagePath: `${pageId}.md`, title: `Page ${pageId}` } : null);

  return null;
}

// A stable pageId -> the harness renders <FakePageContent pageId={current} />
// through this so re-render() calls (rather than fresh route navigations)
// are enough to drive the SAME useSetHeaderInfo effect timing real
// navigation does — the mechanism under suspicion lives entirely in that
// hook + Header's key={pageId}, not in react-router's own remount behavior.
const CurrentPageIdContext = createContext<string | null>(null);

function RoutedFakePageContent() {
  const pageId = useContext(CurrentPageIdContext);

  return <FakePageContent pageId={pageId} />;
}

function harness() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['spaces'], { spaces: [{ slug: 'test-space', name: 'Test Space', pageCount: 5 }] });

  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) {
    queryClient.setQueryData(['page-shares', id], { shares: [] });
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  async function renderWith(pageId: string | null) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <MemoryRouter initialEntries={['/s/test-space']}>
              <TestRouteProvider>
                <CurrentPageIdContext.Provider value={pageId}>
                  <Routes>
                    <Route path="/s/:space" element={<HeaderIslandsRetarget space="test-space"><RoutedFakePageContent /></HeaderIslandsRetarget>} />
                  </Routes>
                </CurrentPageIdContext.Provider>
              </TestRouteProvider>
            </MemoryRouter>
          </ToastProvider>
        </QueryClientProvider>,
      );
    });
    await waitFor(() => {
      if (pageId) {
        expect(container.textContent).toContain(`Page ${pageId}`);
        expect(container.querySelector('[aria-label="History"]')).not.toBeNull();
      } else expect(container.querySelector('[aria-label="History"]')).toBeNull();
    });
  }

  function historyButtonCount() {
    return container.querySelectorAll('[aria-label="History"]').length;
  }

  function shareButtonCount() {
    return container.querySelectorAll('[aria-label="Share"]').length;
  }

  return { renderWith, historyButtonCount, shareButtonCount, cleanup: () => root.unmount() };
}

describe('Header history/share buttons under repeated pageId changes (P1 repro)', () => {
  it('stays at exactly 1 across a plain sequential sequence of distinct pages', async () => {
    const h = harness();
    await h.renderWith(null);
    expect(h.historyButtonCount()).toBe(0);

    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
      await h.renderWith(id);
      expect(h.historyButtonCount()).toBe(1);
      expect(h.shareButtonCount()).toBe(1);
    }

    h.cleanup();
  });

  it('stays at exactly 1 when every navigation passes through the null "loading" gap first (real PageContent behavior)', async () => {
    // The specific timing the hypothesis targets: the OLD registration's
    // cleanup (setInfo(null), from useSetHeaderInfo's own effect cleanup)
    // landing in a SEPARATE commit right before the new page's data arrives,
    // rather than a single direct A -> B transition.
    const h = harness();

    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) {
      await h.renderWith(null); // loading gap, same as PageContent's data === undefined window
      expect(h.historyButtonCount()).toBeLessThanOrEqual(1);
      await h.renderWith(id);
      expect(h.historyButtonCount()).toBe(1);
      expect(h.shareButtonCount()).toBe(1);
    }

    h.cleanup();
  });

  it('stays at exactly 1 bouncing back and forth between two pages 5 times (protocol step c: back/forward)', async () => {
    const h = harness();
    await h.renderWith('p1');

    for (let i = 0; i < 5; i++) {
      await h.renderWith('p2');
      expect(h.historyButtonCount()).toBe(1);
      await h.renderWith('p1');
      expect(h.historyButtonCount()).toBe(1);
    }

    h.cleanup();
  });

  it('reaches exactly 1 (not 8) after navigating through 8 distinct pages in a row, matching the reported count', async () => {
    const h = harness();

    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) {
      await h.renderWith(id);
    }

    expect(h.historyButtonCount()).toBe(1);
    expect(h.shareButtonCount()).toBe(1);
    h.cleanup();
  });

  it('async: stays at exactly 1 when each transition is awaited as its own commit (act(async)), not batched together', async () => {
    const h = harness();

    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) {
      await h.renderWith(null);
      await Promise.resolve();
      await h.renderWith(id);
      await Promise.resolve();
      expect(h.historyButtonCount()).toBe(1);
    }

    h.cleanup();
  });
});
