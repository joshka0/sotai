import { describe, expect, it } from 'vitest';
import { assertDemoAgentRootIntact } from './demo.js';
import { setDemoEnv } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it('the .agent folder itself cannot be deleted, moved or renamed under a demo account; its pages can', () => {
      const demoUser = { email: 'editor@demo.test' };
      const other = { email: 'person@real.test' };

      for (const rel of ['.agent']) {
        expect(() => assertDemoAgentRootIntact(demoUser, rel, 'Deleting the .agent folder')).toThrow(/is disabled in the public demo/);
        expect(() => assertDemoAgentRootIntact(other, rel, 'Deleting the .agent folder')).not.toThrow();
      }

      for (const rel of ['.agent/index.md', '.agent/README.md', '.agent/rules.md', '.agent/nested/index.md', 'notes/.agent', 'notes/index.md', '.agentx.md']) {
        expect(() => assertDemoAgentRootIntact(demoUser, rel, 'Deleting the .agent folder')).not.toThrow();
      }

      setDemoEnv({});
      expect(() => assertDemoAgentRootIntact(demoUser, '.agent', 'Deleting the .agent folder')).not.toThrow();
    });
});
});
