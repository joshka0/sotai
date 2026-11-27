import { describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import { app } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { demoSpaceAdminHeaders, demoSpaceAdminId, freshSpace } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it('.agent stays hidden from a demo account that is only an editor', async () => {
      const f = await freshSpace();
      await authStore.setMembership(f.slug, demoSpaceAdminId, 'editor');
      const res = await app.inject({ method: 'GET', url: `/api/pages/${f.agentId}`, headers: { ...demoSpaceAdminHeaders } });
      expect(res.statusCode).toBe(404);
    });
});
});
