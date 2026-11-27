// @vitest-environment jsdom
// Tests for the room the page opens (TP-163, TP-180): what a patch records in analytics, and the token a share guest joins with.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const providers: Array<{ url: string; room: string; options?: { params?: Record<string, string> } }> = [];

const tracked: unknown[][] = [];

const edited: unknown[][] = [];

const applied: unknown[] = [];

vi.mock('y-websocket', () => ({
  WebsocketProvider: class {
    awareness = { setLocalStateField: () => undefined };
    constructor(url: string, room: string, _doc: unknown, options?: { params?: Record<string, string> }) { providers.push({ url, room, options }); }
    destroy() { /* nothing to close */ }
  },
}));

vi.mock('../../../analytics', () => ({ track: (...args: unknown[]) => { tracked.push(args); }, trackEdit: (...args: unknown[]) => { edited.push(args); } }));

vi.mock('../../../tables/collab/ydoc', async importOriginal => ({ ...(await importOriginal<object>()), applyTablePatches: (_doc: unknown, patches: unknown) => { applied.push(patches); } }));

const identity = { name: 'Mira Okafor', color: '#3366cc', colorLight: '#3366cc33' };

const row = { id: 'r1', values: { name: 'Secret salary 91000' } };

let sessionModule: typeof import('./session');

beforeEach(async () => { providers.length = 0; tracked.length = 0; edited.length = 0; applied.length = 0; sessionModule = await import('./session'); });

afterEach(() => { vi.resetModules(); });

describe('the table room', () => {
  it('TP-163 a patch that creates a row records table_row_add, a row or column patch records an edit of the page, and neither carries cell values', async () => {
    const { openSession } = sessionModule;
    const session = openSession('room-a', 'page-9', identity);
    session.apply([{ kind: 'rows:create', at: 0, rows: [row] }]);
    expect(tracked).toEqual([['table_row_add']]);
    expect(edited).toEqual([['table', 'page-9']]);
    session.apply([{ kind: 'rows:update', rows: [{ id: 'r1', values: { name: 'x' } }] }]);
    session.apply([{ kind: 'columns:delete', id: 'notes' }]);
    expect(tracked).toEqual([['table_row_add']]);
    expect(edited).toHaveLength(3);
    expect(JSON.stringify([...tracked, ...edited])).not.toContain('Secret');
    expect(applied).toHaveLength(3);
  });

  it('TP-163 a view patch records nothing', async () => {
    const { openSession } = sessionModule;
    openSession('room-b', 'page-9', identity).apply([{ kind: 'views:update', id: 'v1', patch: { rowHeight: 'tall' } }, { kind: 'views:create', view: { id: 'v2', name: 'x' } as never }]);
    expect(tracked).toEqual([]);
    expect(edited).toEqual([]);
    expect(applied).toHaveLength(1);
  });

  it('TP-180 a share guest joins the room of the page with the share token, and a signed-in person joins with none', async () => {
    const { openSession, setRoomParams, clearRoomParams } = sessionModule;
    setRoomParams('guest', { share: 'tok-123' });
    openSession('guest', 'page-9', identity);
    openSession('member', 'page-9', identity);
    expect(providers[0]).toMatchObject({ room: 'page-9', options: { params: { share: 'tok-123' } } });
    expect(providers[1].options).toBeUndefined();
    clearRoomParams('guest');
    openSession('guest', 'page-9', identity);
    expect(providers[2].options).toBeUndefined();
  });
});
