import { expect, it } from "vitest";
import * as authStore from "../fixture.js";
import * as userConfluenceCredentials from "../userConfluenceCredentials.js";
import { resolveImportAuth } from "../confluenceImport.js";


export function cases7_1():void {


    it('save=true with a cloud auth missing an email fails the save with a 400 -- no partial/invalid row left behind', async () => {
      const user = await authStore.createUser({ email: 'resolve-auth-save-bad@confimport-test.local', name: 'BadSave', isAdmin: false });
      await authStore.grantCreator(user.id);
      await expect(
        resolveImportAuth(user.id, 'https://wiki.save-bad-test.com/wiki/spaces/X/pages/1/Y', { auth: { kind: 'basic', token: 'tok' }, save: true }),
      ).rejects.toMatchObject({ status: 400 });
      expect(await userConfluenceCredentials.getDecryptedTokenForHost(user.id, 'wiki.save-bad-test.com')).toBeUndefined();
    });
}
