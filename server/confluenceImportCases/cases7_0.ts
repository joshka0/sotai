import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { deleteTestSpace } from "../db/testSchema.js";
import * as authStore from "../fixture.js";
import * as userConfluenceCredentials from "../userConfluenceCredentials.js";
import { getJob, resolveImportAuth, resolveOrCreateTargetSpace, startImportJob } from "../confluenceImport.js";
import { pollUntil, startMockConfluence } from './common0.js';
import { sessionCaller } from './caller.js';






export function cases7_0():void {

    it('rejects a credentialId that does not exist, or belongs to someone else, with a 404 -- never a 403 that would confirm the id is real', async () => {
      const owner = await authStore.createUser({ email: 'resolve-auth-owner@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(owner.id);
      const intruder = await authStore.createUser({ email: 'resolve-auth-intruder@confimport-test.local', name: 'Intruder', isAdmin: false });
      await authStore.grantCreator(intruder.id);
      const cred = await userConfluenceCredentials.saveCredential(owner.id, 'wiki.resolve-auth-test.com', 'pat', 'owner-only-token');

      await expect(
        resolveImportAuth(intruder.id, 'https://wiki.resolve-auth-test.com/wiki/spaces/X/pages/1/Y', { credentialId: cred.id }),
      ).rejects.toMatchObject({ status: 404 });

      await expect(
        resolveImportAuth(intruder.id, 'https://wiki.resolve-auth-test.com/wiki/spaces/X/pages/1/Y', { credentialId: randomUUID() }),
      ).rejects.toMatchObject({ status: 404 });

      // ...but the owner's own credentialId still resolves fine.
      const auth = await resolveImportAuth(owner.id, 'https://wiki.resolve-auth-test.com/wiki/spaces/X/pages/1/Y', { credentialId: cred.id });
      expect(auth).toEqual({ kind: 'pat', token: 'owner-only-token' });
    });


    it('rejects a call with neither credentialId nor auth (defensive -- the route\'s own confluenceImportBodySchema already enforces this before a real request gets here)', async () => {
      const user = await authStore.createUser({ email: 'resolve-auth-neither@confimport-test.local', name: 'Neither', isAdmin: false });
      await authStore.grantCreator(user.id);
      await expect(resolveImportAuth(user.id, 'https://example.com/wiki/spaces/X/pages/1/Y', {})).rejects.toMatchObject({ status: 400 });
    });


    it('a "pat" credentialId resolves to a Bearer auth object, and a full import run actually sends the DECRYPTED token as the Authorization header', async () => {
      const user = await authStore.createUser({ email: 'resolve-auth-happy@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { base, server, authHeaders } = await startMockConfluence('50', 'Via Saved Credential', '<p>Body.</p>');
      let slug: string | undefined;

      try {
        const host = new URL(base).host;
        const cred = await userConfluenceCredentials.saveCredential(user.id, host, 'pat', 'saved-pat-token');

        const pageUrl = `${base}/wiki/spaces/ENG/pages/50/Hello`;
        const auth = await resolveImportAuth(user.id, pageUrl, { credentialId: cred.id });
        expect(auth).toEqual({ kind: 'pat', token: 'saved-pat-token' });

        const resolved = await resolveOrCreateTargetSpace(`Via Credential ${Date.now()}`, user.id);
        slug = resolved.slug;

        const job = await startImportJob(
          { pageUrl, auth, targetPath: '', includeChildren: false, targetSpace: resolved.slug },
          sessionCaller(user),
          { name: user.name, email: user.email },
        );

        await pollUntil(async () => (await getJob(job.id))?.status === 'done', 15_000);
        expect((await getJob(job.id))?.error).toBeNull();

        expect(authHeaders).toContain('Bearer saved-pat-token'); // proves the DECRYPTED token was actually used, not just returned
      } finally {
        await new Promise((r) => server.close(r));

        if (slug) await deleteTestSpace(slug);
      }
    }, 20_000);


    it('a "cloud" credentialId resolves to a Basic auth object built from the decrypted token + stored email, sent as such over the wire', async () => {
      const user = await authStore.createUser({ email: 'resolve-auth-cloud@confimport-test.local', name: 'Cloud Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { base, server, authHeaders } = await startMockConfluence('51', 'Via Cloud Credential', '<p>Body.</p>');
      let slug: string | undefined;

      try {
        const host = new URL(base).host;
        const cred = await userConfluenceCredentials.saveCredential(user.id, host, 'cloud', 'atl-token', { email: 'me@example.com' });

        const pageUrl = `${base}/wiki/spaces/ENG/pages/51/Hello`;
        const auth = await resolveImportAuth(user.id, pageUrl, { credentialId: cred.id });
        expect(auth).toEqual({ kind: 'basic', token: 'atl-token', email: 'me@example.com' }); // 'cloud' (stored) <-> 'basic' (wire) -- see confluenceImport.ts's own comment on this mapping

        const resolved = await resolveOrCreateTargetSpace(`Via Cloud Credential ${Date.now()}`, user.id);
        slug = resolved.slug;

        const job = await startImportJob(
          { pageUrl, auth, targetPath: '', includeChildren: false, targetSpace: resolved.slug },
          sessionCaller(user),
          { name: user.name, email: user.email },
        );

        await pollUntil(async () => (await getJob(job.id))?.status === 'done', 15_000);
        expect((await getJob(job.id))?.error).toBeNull();

        const expectedHeader = `Basic ${Buffer.from('me@example.com:atl-token').toString('base64')}`;
        expect(authHeaders).toContain(expectedHeader);
      } finally {
        await new Promise((r) => server.close(r));

        if (slug) await deleteTestSpace(slug);
      }
    }, 20_000);


    it('save=true persists a raw one-off credential, and a REPEAT import against the same host then succeeds via credentialId alone, with no raw token in sight', async () => {
      const user = await authStore.createUser({ email: 'resolve-auth-save@confimport-test.local', name: 'Saver', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { base, server, authHeaders } = await startMockConfluence('52', 'Save Then Reuse', '<p>Body.</p>');
      let slug1: string | undefined;
      let slug2: string | undefined;

      try {
        const pageUrl = `${base}/wiki/spaces/ENG/pages/52/Hello`;
        const host = new URL(base).host;

        // First run: raw token + save=true -- nothing saved for this host yet.
        expect(await userConfluenceCredentials.getDecryptedTokenForHost(user.id, host)).toBeUndefined();
        const firstAuth = await resolveImportAuth(user.id, pageUrl, { auth: { kind: 'pat', token: 'first-run-token' }, save: true });
        expect(firstAuth).toEqual({ kind: 'pat', token: 'first-run-token' }); // the import itself still uses the raw auth as given, save is a side effect

        const resolved1 = await resolveOrCreateTargetSpace(`Save Then Reuse 1 ${Date.now()}`, user.id);
        slug1 = resolved1.slug;

        const job1 = await startImportJob(
          { pageUrl, auth: firstAuth, targetPath: '', includeChildren: false, targetSpace: resolved1.slug },
          sessionCaller(user),
          { name: user.name, email: user.email },
        );

        await pollUntil(async () => (await getJob(job1.id))?.status === 'done', 15_000);
        expect((await getJob(job1.id))?.error).toBeNull();

        // The credential is now saved for this host, decrypted token intact.
        expect(await userConfluenceCredentials.getDecryptedTokenForHost(user.id, host)).toEqual({ token: 'first-run-token', kind: 'pat' });

        // "Repeat import": credentialId ONLY, no raw token anywhere in this call -- must resolve to the SAME saved token.
        const list = await userConfluenceCredentials.listForUser(user.id);
        const credentialId = list.find((c) => c.host === host)!.id;
        const secondAuth = await resolveImportAuth(user.id, pageUrl, { credentialId });
        expect(secondAuth).toEqual({ kind: 'pat', token: 'first-run-token' });

        const resolved2 = await resolveOrCreateTargetSpace(`Save Then Reuse 2 ${Date.now()}`, user.id);
        slug2 = resolved2.slug;

        const job2 = await startImportJob(
          { pageUrl, auth: secondAuth, targetPath: '', includeChildren: false, targetSpace: resolved2.slug },
          sessionCaller(user),
          { name: user.name, email: user.email },
        );

        await pollUntil(async () => (await getJob(job2.id))?.status === 'done', 15_000);
        expect((await getJob(job2.id))?.error).toBeNull();

        // Both runs actually authenticated on the wire with the SAME decrypted token.
        expect(authHeaders.filter((h) => h === 'Bearer first-run-token').length).toBeGreaterThanOrEqual(2);
      } finally {
        await new Promise((r) => server.close(r));

        if (slug1) await deleteTestSpace(slug1);

        if (slug2) await deleteTestSpace(slug2);
      }
    }, 30_000);
}
