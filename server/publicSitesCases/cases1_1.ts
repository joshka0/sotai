import { browserSocketPolyfill } from '../auth/testSocket.js';
import { expect, it } from "vitest";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import * as awarenessProtocol from "y-protocols/awareness";
import type { PublicSiteInfo } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import { renderIndexHtml } from "../pageMeta.js";
import { updatePublicSettings } from "../publicSiteRoutes.js";
import { invalidatePublicSiteCache, publicSiteUrls, publicSiteForShell, resolvePublicSiteByHost } from "../publicSites.js";
import { createTestSession } from "../auth/testSessions.js";
import { editor, get, guide, port, pub, spaceAdmin } from './fixture1.js';
import { MSG_AWARENESS, MSG_SYNC, SYNC_STEP_1, SYNC_STEP_2, awarenessFrame, openRawVisitor, sleep, syncStep1Frame, type RawVisitor, until } from './common0.js';




export function cases1_1():void {


  it('a public visitor is silent inbound: its awareness update never reaches a signed-in editor in the same room', async () => {
    const { headers } = await createTestSession(editor.id);

    const connect = () =>
      new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, guide.id, new Y.Doc(), {
        WebSocketPolyfill: browserSocketPolyfill(headers),
        connect: true,
        disableBc: true,
      });

    const editorA = connect();
    const editorB = connect(); // positive control: awareness between signed-in peers does flow
    const visitorAwareness = new awarenessProtocol.Awareness(new Y.Doc());
    let visitor: RawVisitor | undefined;

    try {
      await until(() => editorA.synced && editorB.synced, 'both editors synced');
      visitor = await openRawVisitor(port, guide.id);
      await until(() => visitor!.frames.some((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_2), 'visitor got sync step 2');

      editorA.awareness.setLocalState({ user: { name: 'Editor A' } });
      await until(
        () => (editorB.awareness.getStates().get(editorA.awareness.clientID) as { user?: { name?: string } } | undefined)?.user?.name === 'Editor A',
        'editor B sees editor A (control)',
      );

      // The visitor announces itself the way a full client would...
      visitorAwareness.setLocalState({ user: { name: 'Visitor' } });
      visitor.send(awarenessFrame(visitorAwareness));
      // ...then asks for sync again: the step-2 reply proves the server has already consumed (and dropped) the awareness frame ahead of it.
      const step2Before = visitor.frames.filter((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_2).length;
      visitor.send(syncStep1Frame());
      await until(() => visitor!.frames.filter((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_2).length > step2Before, 'server answered the visitor after the awareness frame');
      await sleep(300); // time for a (wrongly) forwarded awareness update to reach the editors

      expect(editorA.awareness.getStates().has(visitorAwareness.clientID)).toBe(false);
      expect(editorB.awareness.getStates().has(visitorAwareness.clientID)).toBe(false);
    } finally {
      visitor?.close();
      visitorAwareness.destroy();
      editorA.destroy();
      editorB.destroy();
    }
  });


  it('a public visitor is silent outbound: editors\' awareness is never sent to it, while sync frames still are', async () => {
    const { headers } = await createTestSession(editor.id);

    const connect = () =>
      new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, guide.id, new Y.Doc(), {
        WebSocketPolyfill: browserSocketPolyfill(headers),
        connect: true,
        disableBc: true,
      });

    const editorA = connect();
    const editorB = connect(); // positive control: the room really does broadcast awareness
    let visitor: RawVisitor | undefined;

    try {
      // Editor A is already present, with a state, BEFORE the visitor joins: the server's
      // on-connect awareness snapshot is the first thing a visitor would otherwise get.
      editorA.awareness.setLocalState({ user: { name: 'Editor A', color: '#ff0000' } });
      await until(
        () => (editorB.awareness.getStates().get(editorA.awareness.clientID) as { user?: { name?: string } } | undefined)?.user?.name === 'Editor A',
        'editor B sees editor A (control)',
      );
      visitor = await openRawVisitor(port, guide.id);
      await until(() => visitor!.frames.some((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_2), 'visitor got sync step 2');

      // A live update after the visitor is in the room.
      editorA.awareness.setLocalState({ user: { name: 'Editor A (moved)', color: '#00ff00' } });
      await until(
        () => (editorB.awareness.getStates().get(editorA.awareness.clientID) as { user?: { name?: string } } | undefined)?.user?.name === 'Editor A (moved)',
        'editor B sees the live awareness update (control)',
      );
      await sleep(300); // time for a (wrongly) forwarded awareness frame to reach the visitor

      expect(visitor.frames.filter((f) => f.type === MSG_AWARENESS)).toEqual([]);
      // The document itself is public and still flows: the server's own step 1 and its step 2 answer to the visitor's.
      expect(visitor.frames.some((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_1)).toBe(true);
      expect(visitor.frames.some((f) => f.type === MSG_SYNC && f.sub === SYNC_STEP_2)).toBe(true);
    } finally {
      visitor?.close();
      editorA.destroy();
      editorB.destroy();
    }
  });


  it('resolvePublicSiteByHost: subdomain, custom domain, main host, unknown and unpublished hosts', async () => {
    await updatePublicSettings(spaceAdmin, pub, { subdomain: 'docs', domain: 'wiki.customer.org', allowDownload: true, allowAssistant: false }, 'https://sotai.example.com');
    expect((await resolvePublicSiteByHost('docs.sites.example.com'))?.slug).toBe(pub);
    expect((await resolvePublicSiteByHost('Docs.Sites.Example.com:443'))?.slug).toBe(pub); // case and port are ignored
    expect((await resolvePublicSiteByHost('wiki.customer.org'))?.slug).toBe(pub);
    expect(await resolvePublicSiteByHost('sotai.example.com')).toBeUndefined(); // the main host is never a site
    expect(await resolvePublicSiteByHost('nope.sites.example.com')).toBeUndefined();
    expect(await resolvePublicSiteByHost('a.docs.sites.example.com')).toBeUndefined(); // exactly one label
    expect(await resolvePublicSiteByHost('other.customer.org')).toBeUndefined();
    expect(await resolvePublicSiteByHost(undefined)).toBeUndefined();

    // the GET /api/public/site route resolves by Host and serves the site at '/'
    const byHost = await get('/api/public/site', { host: 'docs.sites.example.com' });
    expect(byHost.statusCode).toBe(200);
    expect(byHost.json<PublicSiteInfo>()).toMatchObject({ space: pub, mode: 'host' });
    expect((await get('/api/public/site', { host: 'sotai.example.com' })).statusCode).toBe(404);

    // the HTML shell names the site and marks it for the SPA
    const shell = await publicSiteForShell('wiki.customer.org', '/');
    const html = renderIndexHtml('<html><head><title>Sotai</title></head><body></body></html>', 'https://wiki.customer.org', '/', shell);
    expect(html).toContain('<meta name="sotai-public-site" content="' + pub + '" />');
    expect(html).toMatch(/<title>Pub Docs \d+<\/title>/);
    expect(renderIndexHtml('<html><head><title>Sotai</title></head></html>', 'https://sotai.example.com', '/')).not.toContain('sotai-public-site');

    expect(publicSiteUrls(pub, { subdomain: 'docs', domain: 'wiki.customer.org' }, '')).toEqual({
      path: `https://sotai.example.com/public/${pub}`,
      subdomain: 'https://docs.sites.example.com',
      domain: 'https://wiki.customer.org',
    });

    // un-publishing stops the host from resolving (settings are kept)
    await authStore.setSpaceVisibility(pub, 'instance');
    invalidatePublicSiteCache();
    expect(await resolvePublicSiteByHost('docs.sites.example.com')).toBeUndefined();
    expect((await get(`/api/public/spaces/${pub}`)).statusCode).toBe(404);
    await authStore.setSpaceVisibility(pub, 'public');
    invalidatePublicSiteCache();
    expect((await resolvePublicSiteByHost('docs.sites.example.com'))?.slug).toBe(pub);
  });
}
