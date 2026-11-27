import { describe, expect, it } from 'vitest';
import { setDemoEnv, demoAdminHeaders } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { DEMO_MSG, demoSpaceAdminHeaders, freshSpace, CASES, call } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it.each(CASES)('demo mode off: $name is not refused for the demo account either', async (c) => {
      setDemoEnv({});
      const f = await freshSpace();
      const res = await call(c, f, c.instanceAdmin ? demoAdminHeaders : demoSpaceAdminHeaders);
      expect(res.body).not.toMatch(DEMO_MSG);
    });
});
});
