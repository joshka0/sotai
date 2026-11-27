import { expect, it } from "vitest";
import * as authStore from "../fixture.js";
import { deleteTestSpace } from "../db/testSchema.js";
import { queryOne } from "../db/pool.js";
import { getPublicSettings, updatePublicSettings } from "../publicSiteRoutes.js";
import { getSpacePublicSettings } from "../publicSites.js";
import * as storage from "../fixture.js";
import { restoreTrashItem } from "../trash/service.js";
import { editor, instanceAdmin, other, spaceAdmin } from './fixture1.js';



export function cases1_2():void {


  it('PUT public-settings: an editor is refused, a space admin and an instance admin are not; duplicates and reserved hosts are rejected', async () => {
    const origin = 'https://sotai.example.com';
    const body = { subdomain: 'other-docs', domain: 'docs.other.org', allowDownload: false, allowAssistant: true, indexing: true, primaryHost: 'auto' as const };

    await expect(updatePublicSettings(editor, other, body, origin)).rejects.toMatchObject({ status: 403 });
    await expect(getPublicSettings(editor, other, origin)).rejects.toMatchObject({ status: 403 });
    await expect(updatePublicSettings(spaceAdmin, 'no-such-space', body, origin)).rejects.toMatchObject({ status: 404 });

    const saved = await updatePublicSettings(spaceAdmin, other, body, origin);
    expect(saved).toMatchObject({
      visibility: 'public',
      settings: body,
      urls: { path: `https://sotai.example.com/public/${other}`, subdomain: 'https://other-docs.sites.example.com', domain: 'https://docs.other.org' },
      sitesDomain: 'sites.example.com',
      mainHost: 'sotai.example.com',
    });
    expect((await getPublicSettings(instanceAdmin, other, origin)).settings).toEqual(body);

    // `pub` already holds subdomain "docs" and domain "wiki.customer.org" (previous test)
    await expect(updatePublicSettings(instanceAdmin, other, { ...body, subdomain: 'docs' }, origin)).rejects.toMatchObject({ status: 409, message: 'subdomain is already taken' });
    await expect(updatePublicSettings(instanceAdmin, other, { ...body, domain: 'wiki.customer.org' }, origin)).rejects.toMatchObject({ status: 409, message: 'domain is already in use' });
    await expect(updatePublicSettings(spaceAdmin, other, { ...body, domain: 'sotai.example.com' }, origin)).rejects.toMatchObject({ status: 400 });
    await expect(updatePublicSettings(spaceAdmin, other, { ...body, domain: 'sites.example.com' }, origin)).rejects.toMatchObject({ status: 400 });
    await expect(updatePublicSettings(spaceAdmin, other, { ...body, domain: 'x.sites.example.com' }, origin)).rejects.toMatchObject({ status: 400 });
    expect((await getPublicSettings(spaceAdmin, other, origin)).settings).toEqual(body); // failed saves changed nothing
  });


  it('delete -> restore of a published space keeps its visibility and publish settings; a domain taken meanwhile is left empty', async () => {
    const origin = 'https://sotai.example.com';
    const slug = (await storage.createSpace(`Pub Trash ${Date.now()}`, spaceAdmin.id)).slug;
    await authStore.setMembership(slug, instanceAdmin.id, 'admin');
    await authStore.setSpaceVisibility(slug, 'public');
    const settings = { subdomain: 'trashed', domain: 'trashed.customer.org', allowDownload: true, allowAssistant: true, indexing: false, primaryHost: 'subdomain' as const };
    await updatePublicSettings(instanceAdmin, slug, settings, origin);

    await storage.deleteSpace(slug, instanceAdmin.id);
    const row = await queryOne<{ id: string }>("SELECT id FROM trash_items WHERE kind = 'space' AND space_slug = $1", [slug]);
    // another space claims the custom domain while this one sits in the trash
    await updatePublicSettings(spaceAdmin, other, { subdomain: null, domain: 'trashed.customer.org', allowDownload: false, allowAssistant: false }, origin);

    const result = await restoreTrashItem(instanceAdmin, row!.id);
    expect(result.space).not.toBe(slug);
    const restored = await getSpacePublicSettings(result.space);
    expect(restored?.visibility).toBe('private');
    expect(restored?.settings).toEqual({ ...settings, domain: null });
    await deleteTestSpace(result.space);
  });
}
