import { textPage } from '../content/fixture.js';
import { listPageVersions, readPageVersion } from '../content/history.js';
import * as path from "node:path";
import { type FastifyInstance } from "fastify";
import { afterAll, beforeAll } from "vitest";
import type { TagPagesResponse, User } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import { deleteTestSpace, setUpTestSchema } from "../db/testSchema.js";
import * as pageAccess from "../fixture.js";
import * as storage from "../fixture.js";
import { sessionHeadersFor } from "../auth/testSessions.js";
import { buildApp, sh } from './common0.js';

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export let owner: User;

 // space admin
  export let editor: User;

  export let viewer: User;

  export let outsider: User;

  export let ownerAuth: Record<string, string>;

  export let editorAuth: Record<string, string>;

  export let viewerAuth: Record<string, string>;

  export let outsiderAuth: Record<string, string>;

  export let slug: string;



  export const before: Record<string, string> = {};


  export const read = async (rel: string): Promise<string> => {
    const id = await storage.getEntryIdByExactPath(slug, rel);

    if (!id) throw new Error(`no page ${slug}/${rel}`);

    return storage.readCommittedBody(id);
  };


  /** The page's latest version equals its committed body (one version per write). */
  export const expectCommittedVersion = async (rel: string): Promise<void> => {
    const id = await storage.getEntryIdByExactPath(slug, rel);

    if (!id) throw new Error(`no page ${slug}/${rel}`);
    const versions = await listPageVersions(id);

    if (versions.length === 0) throw new Error(`no version for ${rel}`);

    if ((await readPageVersion(id, versions[0]!.rev)) !== (await storage.readCommittedBody(id))) throw new Error(`version body differs for ${rel}`);
  };

  export const cookieOf = async (user: User): Promise<Record<string, string>> => (await sessionHeadersFor(user.id));

  export const tagPages = async (tag: string, auth = editorAuth, qs = ''): Promise<{ status: number; body: TagPagesResponse }> => {
    const res = await app.inject({ method: 'GET', url: `/api/spaces/${slug}/tags/${tag}/pages${qs}`, headers: auth });

    return { status: res.statusCode, body: res.json<TagPagesResponse>() };
  };

  export const rename = (from: string, to: string, auth = editorAuth) =>
    app.inject({ method: 'POST', url: `/api/spaces/${slug}/tags/rename`, headers: auth, payload: { from, to } });


export function fixture1():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await buildApp();
    const stamp = Date.now();
    const mk = (n: string, admin = false) => authStore.createUser({ email: `${n}-${stamp}@tags-test.local`, name: n, isAdmin: admin });
    owner = await mk('Owner');
    editor = await mk('Editor');
    viewer = await mk('Viewer');
    outsider = await mk('Outsider');
    ownerAuth = await cookieOf(owner);
    editorAuth = await cookieOf(editor);
    viewerAuth = await cookieOf(viewer);
    outsiderAuth = await cookieOf(outsider);

    slug = (await storage.createSpace(`Tags Test ${stamp}`, owner.id)).slug;
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');
    await authStore.setMembership(slug, viewer.id, 'viewer');

    const put = async (rel: string, text: string): Promise<void> => {
      await textPage(slug,rel,text);
    };

    await put(
      'a.md',
      '# Alpha\n\nIntro #Work/Alpha and #work, then #work/alpha/sub: end.\n\n`#work in code` and [link #work](https://x.io/#work) and \\#work and C#work.\n\n```\n#work in a fence\n```\n\nLast line, no trailing newline #work',
    );
    await put('b.md', '---\ntitle: Bee\ntags: [Work, ideas]   # kept\nowner: Ada\n---\n# Bee\n\nNo tags in the body.\n');
    await put('c.md', '---\ntags:\n  - Work/Beta   # keep this comment\n  - other\nlabels: work\n---\n# Cee\n\nBody #WORK and #workflow.\n');
    await put('d.md', '---\ntags: "work, personal"\n---\n# Dee\n\n#personal only in the body\n');
    await put('crlf.md', '---\r\ntags: [work]\r\n---\r\n# Crlf\r\n\r\nText #work end\r\n');
    await put('h.md', '# Haystack\n\n#workflow and #network and #homework are different tags.\n');
    await put('_templates/t.md', '# Template\n\n#work\n');
    await put('hidden.md', '# Hidden\n\nA restricted page #work\n');
    await put('readonly.md', '# Read only\n\nGranted as viewer #work\n');
    await put('uk.md', '# Укр\n\nТекст #Проєкт/Альфа і #проєкт тут, а #проєктний — інший тег.\n');
    await put('lab1.md', '---\nlabels: [Legacy, keepme]\n---\n# Lab one\n\nBody.\n');
    await put('lab2.md', '---\nlabels:\n  - Legacy/Sub   # why\n  - other\n---\n# Lab two\n\nBody #legacy here.\n');
    await put('lab3.md', '---\ntags: [keepme, Legacy]\nlabels: [Legacy, Legacy/new, other]\n---\n# Lab three\n');
    await put('lab4.md', '---\ntags: [legacy]\nlabels: [other]\n---\n# Lab four\n');
    await put('lab5.md', '---\nlabels: [keep, other]\ntags: [also]\n---\n# Lab five, no legacy tag\n');
    await put('live.md', '---\ntags: [liveword]\n---\n# Live\n\nText #liveword and more #liveword/sub\n');
    await put('.agent/notes.md', '# Agent notes\n\n#work in an admin-only page\n');

    const idOf = async (rel: string): Promise<string> => (await storage.getEntryIdByExactPath(slug, rel))!;
    await pageAccess.setAccess(owner, (await storage.getEntry(await idOf('.agent/notes.md')))!, 'restricted', []);
    await pageAccess.setAccess(owner, (await storage.getEntry(await idOf('hidden.md')))!, 'restricted', []);
    await pageAccess.setAccess(owner, (await storage.getEntry(await idOf('readonly.md')))!, 'restricted', [{ userId: editor.id, role: 'viewer' }]);

    for (const rel of ['a.md', 'b.md', 'c.md', 'd.md', 'crlf.md', 'h.md', '_templates/t.md', 'hidden.md', 'readonly.md', '.agent/notes.md']) before[rel] = await read(rel);
  });


  afterAll(async () => {
    await app.close();
    await deleteTestSpace(slug);
    await teardownSchema();
  });
}
