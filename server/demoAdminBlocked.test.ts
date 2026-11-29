import { describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import * as storage from './fixture.js';
import { demoAdminHeaders } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { DEMO_MSG, demoSpaceAdminHeaders, freshSpace, CASES, call } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it.each(CASES)('demo account, space admin: $name -> 403 "... is disabled in the public demo"', async (c) => {
      const f = await freshSpace();
      // The instance-admin-only routes are reached by the demo instance admin; the rest by the demo account that is a space admin.
      const res = await call(c, f, c.instanceAdmin ? demoAdminHeaders : demoSpaceAdminHeaders);
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(DEMO_MSG);
      // Nothing changed.
      expect(await storage.spaceExists(f.slug)).toBe(true);
      expect(await authStore.getMembershipRole(f.slug, f.otherId)).toBe('viewer');
    });
});
});
