import { expect as expectPage, type Page } from '@playwright/test';

interface Fiber {
  tag: number;
  child: Fiber | null;
  sibling: Fiber | null;
  memoizedProps: { value?: unknown } | null;
}

type RetainedPush = (url: string, state: { startEditing: boolean }) => void;

type RootObservation = { query: number; auth: number; settings: number; clients: number[]; push: RetainedPush | null };

declare global {
  interface Window {
    __foldkitAcceptance: { queryProviders: number; authProviders: number; settingsProviders: number; applicationRoots: number; clientIds: number[] };
    __foldkitAcceptancePush: RetainedPush | null;
    __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      supportsFiber: boolean;
      inject: () => number;
      onCommitFiberRoot: (id: number, root: { current: Fiber }) => void;
      onCommitFiberUnmount: () => void;
    };
  }
}

// Observe the real renderer. No provider, component or transport is replaced.
export async function observeProviders(page: Page) {
  await page.addInitScript(() => {
    const roots = new Map<object, RootObservation>();
    const clients = new WeakMap<object, number>();
    let nextClient = 0;
    window.__foldkitAcceptance = { queryProviders: 0, authProviders: 0, settingsProviders: 0, applicationRoots: 0, clientIds: [] };
    window.__foldkitAcceptancePush = null;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberUnmount: () => {},
      onCommitFiberRoot: (_id, root) => {
        const counts: RootObservation = { query: 0, auth: 0, settings: 0, clients: [], push: null };

        const visit = (fiber: Fiber | null): void => {
          if (!fiber) return;
          const value = fiber.memoizedProps?.value;

          if (fiber.tag === 10 && value && typeof value === 'object') {
            if ('getQueryCache' in value && typeof value.getQueryCache === 'function') {
              counts.query++;

              if (!clients.has(value)) clients.set(value, ++nextClient);
              const client = clients.get(value);

              if (client !== undefined) counts.clients.push(client);
            }

            if ('user' in value && 'logout' in value && 'loggingOut' in value) counts.auth++;

            if ('theme' in value && 'width' in value && 'setTheme' in value) counts.settings++;

            if ('navigator' in value && value.navigator !== null && typeof value.navigator === 'object') {
              const navigator = value.navigator;

              if ('push' in navigator && typeof navigator.push === 'function') {
                const push = navigator.push;
                counts.push = (url, state) => {
                  push.call(navigator, url, state);
                };
              }
            }
          }

          visit(fiber.child);
          visit(fiber.sibling);
        };

        visit(root.current);
        roots.set(root, counts);
        const application = [...roots.values()].filter((value) => value.query > 0);
        window.__foldkitAcceptancePush = application.find((value) => value.push !== null)?.push ?? null;
        window.__foldkitAcceptance = {
          queryProviders: application.reduce((sum, value) => sum + value.query, 0),
          authProviders: application.reduce((sum, value) => sum + value.auth, 0),
          settingsProviders: application.reduce((sum, value) => sum + value.settings, 0),
          applicationRoots: application.length,
          clientIds: application.flatMap((value) => value.clients),
        };
      },
    };
  });
}

export async function pushRetainedRoute(page: Page, request: { url: string; state: { startEditing: boolean } }) {
  await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptancePush !== null)).toBe(true);
  await page.evaluate(({ url, state }) => {
    const push = window.__foldkitAcceptancePush;

    if (push === null) throw new Error('The application retained router was not observed');
    push(url, state);
  }, request);
}

export async function followDocumentLink(page: Page, url: string, attributes: Record<string, string> = {}) {
  await page.evaluate(
    ({ url, attributes }) => {
      document.getElementById('acceptance-navigation-link')?.remove();
      const link = document.createElement('a');
      link.id = 'acceptance-navigation-link';
      link.textContent = 'Acceptance destination';
      link.href = url;

      for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
      document.body.append(link);
    },
    { url, attributes },
  );

  return page.locator('#acceptance-navigation-link');
}
