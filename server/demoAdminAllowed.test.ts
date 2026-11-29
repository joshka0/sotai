import { describe, expect, it } from 'vitest';
import { realAdminHeaders } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { DEMO_MSG, realSpaceAdminHeaders, freshSpace, CASES, call } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it.each(CASES.filter((c) => !c.blockedForAll))('not a demo account (demo mode on): $name is not refused by the demo guard', async (c) => {
      const f = await freshSpace();
      const cookie = c.instanceAdmin ? realAdminHeaders : realSpaceAdminHeaders;
      const res = await call(c, f, cookie);
      expect(res.body).not.toMatch(DEMO_MSG);
    });
});
});
