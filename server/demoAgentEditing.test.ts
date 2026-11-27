import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { app } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';
import { demoSpaceAdminHeaders, freshSpace } from './demoAdminFixture.js';
import { adminFixture } from './demoAdminFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();
describe('space-admin actions (demo-admin-guards)',()=>{adminFixture();


    it('.agent stays readable and editable for the demo space admin', async () => {
      const f = await freshSpace();
      const read = await app.inject({ method: 'GET', url: `/api/pages/${f.agentId}`, headers: { ...demoSpaceAdminHeaders } });
      expect(read.statusCode).toBe(200);
      const text = `Always answer briefly ${randomBytes(3).toString('hex')}`;
      const write = await app.inject({ method: 'PUT', url: `/api/pages/${f.agentId}`, headers: { ...demoSpaceAdminHeaders }, payload: { markdown: `# Rules\n\n${text}\n` } });
      expect(write.statusCode).toBe(200);
      const again = await app.inject({ method: 'GET', url: `/api/pages/${f.agentId}`, headers: { ...demoSpaceAdminHeaders } });
      expect(again.json().markdown).toContain(text);
      // A new page can be added inside .agent too.
      const created = await app.inject({ method: 'POST', url: '/api/pages', headers: { ...demoSpaceAdminHeaders }, payload: { space: f.slug, parentPath: '.agent', title: 'More rules', kind: 'doc' } });
      expect(created.statusCode).toBe(201);
    });
});
});
