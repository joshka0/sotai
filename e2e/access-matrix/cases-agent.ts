// A01-A05 (the `.agent` folder): a page under the space-root `.agent` folder is readable only by someone who
// administers the space (an instance admin, or Manage on the space) acting as themselves. Everyone else gets the
// answer for a page that is not there, whatever grants the page carries; an administrator's API token is no
// administrator; `.agent` deeper in a path is an ordinary folder.
import assert from 'node:assert/strict';
import { type World, type Person, type Auth, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, type Room } from './helpers.ts';

type Reader = { name: string; auth: Auth; admin: boolean; person?: Person };

type Rules = { r: Room; readers: Reader[]; rules: string; deep: string; deeper: string; hashtag: string; body: string; title: string };

/** A room whose `.agent` folder holds two pages, and everyone who may try to read them. */
async function agentRoom(w: World, label: string): Promise<Rules> {
  const r = await room(w, label);
  const tag = marker('agent');
  const body = `agentbody${tag.replace(/[^a-z0-9]/gi, '')}`;
  const title = `Rules${tag.replace(/[^a-z0-9]/gi, '')}`;
  const hashtag = `agenttag${tag.replace(/[^a-z0-9]/gi, '').toLowerCase()}`;
  const editor = await w.person('editor');
  const viewer = await w.person('viewer');
  const grantee = await w.person('grantee');
  await w.grant(r.space.id, editor, 'editor', 'user', as(r.mona));
  await w.grant(r.space.id, viewer, 'viewer', 'user', as(r.mona));

  const create = async (parentPath: string, name: string, markdown: string) => {
    const made = w.ok(await w.http('/api/pages', 'POST', { space: r.space.slug, parentPath, title: name, kind: 'doc' }, as(r.mona)), `create ${parentPath}/${name}`);
    w.ok(await w.http(`/api/pages/${made.id}`, 'PUT', { markdown }, as(r.mona)), 'write the page');

    return String(made.id);
  };

  const rules = await create('.agent', title, `# ${title}\n\nAlways answer in haiku. ${body} #${hashtag}\n\nSee [[Missing target ${tag}]].\n`);
  const deep = await create('.agent/sub', `${title} deep`, `# ${title} deep\n\n${body}deep\n`);
  const deeper = await create('notes/.agent', `Deeper note ${tag}`, `# Deeper note ${tag}\n\nordinary page\n`);
  // The grantee holds nothing in the space but a grant on the rules page itself.
  await w.restrict(rules, as(r.mona));
  await w.grant(rules, grantee, 'viewer', 'user', as(r.mona));

  const readers: Reader[] = [
    { name: 'space admin (manager)', auth: as(r.mona), admin: true, person: r.mona },
    { name: 'instance admin without a grant', auth: as(w.admin), admin: true, person: w.admin },
    { name: 'editor', auth: as(editor), admin: false, person: editor },
    { name: 'viewer', auth: as(viewer), admin: false, person: viewer },
    { name: 'holder of a page grant on the rules page', auth: as(grantee), admin: false, person: grantee },
    { name: "space admin's API token", auth: { token: await w.pat(r.mona, ['read', 'write']) }, admin: false },
    { name: "editor's API token", auth: { token: await w.pat(editor, ['read']) }, admin: false },
  ];

  return { r, readers, rules, deep, deeper, hashtag, body, title };
}

const answer = (w: World, route: string, who: Reader) => w.http(route, 'GET', undefined, who.auth);

const hides = (text: string, a: Rules) => !text.includes(a.body) && !text.includes(a.title) && !text.includes(a.rules) && !text.includes(a.hashtag);

export function agentCases(w: World): Case[] {
  return [
    { id: 'A01', name: 'A01_every_page_read_route_of_a_agent_page_opens_for_an_administrator_and_answers_404_to_everyone_else', run: async () => {
      const a = await agentRoom(w, 'Agent pages');
      const slug = a.r.space.slug;
      const path = (await answer(w, `/api/pages/${a.rules}`, a.readers[0])).body?.path as string;
      assert.equal(path.startsWith('.agent/'), true, 'control: the manager reads the page, and it is under .agent');
      const routes = (id: string) => [`/api/pages/${id}`, `/api/pages/${id}/meta`, `/api/pages/${id}/history`, `/api/pages/${id}/history/1`, `/api/pages/${id}/embed`, `/api/pages/${id}/subtree`, `/api/pages/${id}/my-role`, `/api/pages/${id}/backlinks`, `/api/pages/${id}/graph`, `/api/pages/${id}/comment-threads`, `/api/pages/${id}/properties`];

      for (const who of a.readers) {
        for (const route of [...routes(a.rules), ...routes(a.deep), `/api/resolve?space=${slug}&path=${encodeURIComponent(path)}`]) {
          const wire = await answer(w, route, who);

          if (who.admin) {
            assert.equal(wire.status, 200, `${who.name}: ${route} opens for an administrator, got ${wire.status}`);
          } else {
            assert.equal(wire.status, 404, `${who.name}: ${route} answers as for a page that is not there, got ${wire.status}`);
            assert.ok(hides(wire.text, a), `${who.name}: ${route} says nothing of the page`);
          }
        }
      }

      const posted = await w.http(`/api/pages/${a.rules}/comment-threads`, 'POST', { body: 'peeking' }, as(a.readers[2].person!));
      assert.equal(posted.status, 404, 'an editor cannot comment on the page');
    } },

    { id: 'A02', name: 'A02_the_tree_the_lists_and_the_graph_hold_the_agent_pages_for_an_administrator_and_for_no_one_else', run: async () => {
      const a = await agentRoom(w, 'Agent lists');
      const slug = a.r.space.slug;

      for (const who of a.readers) {
        const tree = await answer(w, `/api/spaces/${slug}/tree`, who);
        const lists = ['graph', 'orphans', 'unresolved-links', 'tags', 'property-types'].map((name) => `/api/spaces/${slug}/${name}`);

        if (tree.status !== 200) {
          assert.ok([401, 403, 404].includes(tree.status), `${who.name}: the tree is refused or open, got ${tree.status}`);
          assert.ok(hides(tree.text, a), `${who.name}: a refused tree says nothing of the page`);
          continue;
        }

        const listed = tree.text.includes(a.rules) || tree.text.includes('"path":".agent');
        assert.equal(listed, who.admin, `${who.name}: the tree ${who.admin ? 'holds' : 'does not hold'} the .agent folder and its pages`);

        if (!who.admin) assert.ok(hides(tree.text, a), `${who.name}: the tree says nothing of the rules`);
        assert.ok(tree.text.includes(a.deeper), `${who.name}: notes/.agent/ is an ordinary folder in the tree`);

        for (const route of lists) {
          const wire = await answer(w, route, who);
          assert.equal(wire.status, 200, `${who.name}: ${route}`);

          if (!who.admin) assert.ok(hides(wire.text, a), `${who.name}: ${route} says nothing of the rules`);
        }

        const space = (await answer(w, '/api/spaces', who)).body?.spaces?.find((s: any) => s.slug === slug);

        if (space && !who.admin) assert.equal(space.agentRules?.path, undefined, `${who.name}: the rules indicator has no folder to open`);

        if (who === a.readers[0]) assert.equal(space?.agentRules?.path, '.agent', `${who.name}: the administrator gets the folder to open`);
      }
    } },

    { id: 'A03', name: 'A03_search_with_and_without_a_space_finds_the_agent_pages_for_an_administrator_and_for_no_one_else', run: async () => {
      const a = await agentRoom(w, 'Agent search');
      const slug = a.r.space.slug;
      const queries = [a.body, a.body.slice(0, 8), a.title.slice(0, 8), `${a.title}x`, `tag:${a.hashtag}`, 'in:.agent/'];

      for (const who of a.readers) {
        for (const q of queries) {
          for (const scope of [`&space=${slug}`, '']) {
            const wire = await answer(w, `/api/search?q=${encodeURIComponent(q)}${scope}`, who);
            const hits: any[] = wire.status === 200 ? wire.body.hits : [];
            const found = hits.some((h) => h.id === a.rules || h.id === a.deep);

            if (who.admin && q === a.body) assert.ok(found, `${who.name}: "${q}"${scope ? ' in the space' : ' everywhere'} finds the rules`);

            if (!who.admin) assert.ok(!found && hides(JSON.stringify(hits), a), `${who.name}: "${q}"${scope ? ' in the space' : ' everywhere'} finds nothing of the rules`);
          }
        }
      }
    } },

    { id: 'A04', name: 'A04_the_live_room_of_a_agent_page_opens_for_an_administrator_and_answers_404_to_everyone_else', run: async () => {
      const a = await agentRoom(w, 'Agent live');

      for (const who of a.readers.filter((reader) => reader.person)) {
        for (const page of [a.rules, a.deep]) {
          const { status } = await w.tryConnect(page, who.person!);
          assert.equal(status, who.admin ? 101 : 404, `${who.name}: the room of the page answers ${who.admin ? 101 : 404}, got ${status}`);
        }

        const ordinary = await w.tryConnect(a.deeper, who.person!);

        if (who.person!.id !== a.readers[4].person!.id) assert.equal(ordinary.status, 101, `${who.name}: notes/.agent/ is an ordinary room`);
      }
    } },

    { id: 'A05', name: 'A05_moving_a_page_into_the_agent_folder_hides_it_and_moving_it_out_shows_it_again_and_the_deeper_agent_folder_is_not_special', run: async () => {
      const a = await agentRoom(w, 'Agent moves');
      const [mona, , editor] = a.readers;
      const page = await w.page(mona.person!.cookie, a.r.space.id, `Traveller ${a.hashtag}`, `Traveller ${a.hashtag}\n`);
      assert.equal((await answer(w, `/api/pages/${page}`, editor)).status, 200, 'control: the editor reads the page');
      const into = await w.http(`/api/pages/${page}/move`, 'POST', { toParentPath: '.agent' }, as(mona.person!));
      assert.equal(into.status, 200, `the manager moves the page into .agent, got ${into.status}`);
      assert.equal((await answer(w, `/api/pages/${page}`, editor)).status, 404, 'the editor loses the page at once');
      assert.equal((await answer(w, `/api/pages/${page}`, mona)).status, 200, 'the manager still reads it');
      const out = await w.http(`/api/pages/${page}/move`, 'POST', { toParentPath: '' }, as(mona.person!));
      assert.equal(out.status, 200, `the manager moves the page out again, got ${out.status}`);
      assert.equal((await answer(w, `/api/pages/${page}`, editor)).status, 200, 'the editor reads it again');
      const mine = await w.page(editor.person!.cookie, a.r.space.id, `Editor page ${a.hashtag}`, 'mine\n');
      const refused = await w.http(`/api/pages/${mine}/move`, 'POST', { toParentPath: '.agent' }, as(editor.person!));
      assert.equal(refused.status, 403, `an editor cannot move a page into .agent, got ${refused.status}`);
      const deeperMove = await w.http(`/api/pages/${mine}/move`, 'POST', { toParentPath: 'notes/.agent' }, as(editor.person!));
      assert.equal(deeperMove.status, 200, `an editor may move a page into notes/.agent, got ${deeperMove.status}`);
    } },
  ];
}
