import * as authorization from './authorization/store.js';
import { describe, expect, it } from 'vitest';
import { app } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { DEMO_MSG, demoSpaceAdminHeaders, freshSpace } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it('the .agent folder cannot be deleted or moved over HTTP by a demo account', async () => {
      const f = await freshSpace();
      const folder = (await authorization.current()).nodes.find(n => n.space === f.slug && n.type === 'folder' && n.path === '.agent')!;

      const attempts = [
        { method: 'DELETE' as const, url: `/api/nodes/${folder.id}`, payload: undefined },
        { method: 'POST' as const, url: `/api/nodes/${folder.id}/move`, payload: { destination: f.slug } },
      ];

      for (const a of attempts) {
        const res = await app.inject({ method: a.method, url: a.url, headers: { ...demoSpaceAdminHeaders }, payload: a.payload });
        expect(res.statusCode).toBe(403);
        expect(res.json().error).toMatch(DEMO_MSG);
      }
    });
});
});
