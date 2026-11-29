import { describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import { app, realAdminHeaders } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { realSpaceAdminHeaders, freshSpace } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it('the destructive actions really go through for an ordinary admin (the guard is the only difference)', async () => {
      const f = await freshSpace();
      const removed = await app.inject({ method: 'DELETE', url: `/api/nodes/${f.slug}/grants/user/${f.otherId}`, headers: { ...realSpaceAdminHeaders } });
      expect(removed.statusCode).toBe(200);
      expect(await authStore.getMembershipRole(f.slug, f.otherId)).toBeUndefined();
      const revoked = await app.inject({ method: 'DELETE', url: `/api/invites/${f.inviteId}`, headers: { ...realAdminHeaders } });
      expect(revoked.statusCode).toBe(200);
    });
});
});
