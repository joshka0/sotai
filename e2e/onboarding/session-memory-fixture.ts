import { expect as expectPage, type Page } from '@playwright/test';

declare global {
  interface Window {
    __sessionAcceptance: { blockRooms: boolean; memoryOnly: boolean; blockedRooms: number; storageFailures: number; sockets: WebSocket[]; restore: () => void };
  }
}

export async function memoryFaults(page: Page) {
  await page.addInitScript(() => {
    const NativeSocket = window.WebSocket; const nativeOpen = indexedDB.open.bind(indexedDB);
    const sockets: WebSocket[] = [];

    const state = { blockRooms: false, memoryOnly: true, blockedRooms: 0, storageFailures: 0, sockets, restore: () => {
      state.blockRooms = false; state.memoryOnly = false;
    } };

    window.__sessionAcceptance = state;
    indexedDB.open = (...args) => {
      if (state.memoryOnly) { state.storageFailures++; throw new DOMException('Storage is unavailable', 'QuotaExceededError'); }

      return nativeOpen(...args);
    };

    window.WebSocket = class extends NativeSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (state.blockRooms && new URL(String(url), location.href).pathname.startsWith('/collab/')) {
          state.blockedRooms++; throw new Error('Room connection unavailable');
        }

        super(url, protocols); state.sockets.push(this);
      }
    };
  });
}

export async function unsyncedEdit(page: Page, marker: string) {
  await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
  const editor = page.locator('.cm-content[contenteditable="true"]').first(); await expectPage(editor).toBeVisible();
  await expectPage(editor).toContainText('Private session sentinel.');
  await expectPage.poll(() => page.evaluate(() => window.__sessionAcceptance.storageFailures)).toBeGreaterThan(0);
  await expectPage.poll(() => page.evaluate(() => window.__sessionAcceptance.sockets.some(socket => new URL(socket.url).pathname.startsWith('/collab/') && socket.readyState === WebSocket.OPEN))).toBe(true);
  await page.evaluate(() => {
    window.__sessionAcceptance.blockRooms = true;

    for (const socket of window.__sessionAcceptance.sockets) if (new URL(socket.url).pathname.startsWith('/collab/')) socket.close();
  });
  await expectPage.poll(() => page.evaluate(() => {
    const rooms = window.__sessionAcceptance.sockets.filter(socket => new URL(socket.url).pathname.startsWith('/collab/'));

    return rooms.length > 0 && rooms.every(socket => socket.readyState === WebSocket.CLOSED);
  })).toBe(true);
  await expectPage.poll(() => page.evaluate(() => window.__sessionAcceptance.blockedRooms)).toBeGreaterThan(0);
  await editor.click(); await editor.press('ControlOrMeta+End'); await page.keyboard.insertText(`\n${marker}\n`);
  await expectPage(editor).toContainText(marker);
}

