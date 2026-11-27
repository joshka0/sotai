// R08-R10, R12, R14, R17: every route that returns the content of a page writes
// one entry for each page it returns (rules 107 and 114; ROUTES.md verdicts).
import assert from 'node:assert/strict';
import { type World, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, expectReads, expectNoReads, added, open, type Room } from './helpers.ts';

/** Opens each route once and expects exactly one entry for `page` per open. */
async function oneEntryEach(w: World, r: Room, page: string, routes: string[], markers: Record<string, string>, label: string) {
  for (const route of routes) {
    await expectReads(w, r, [page], () => open(w, route, markers[route] ? [markers[route]] : [], `${label} ${route}`), `${label} ${route}`);
  }
}

const children = async (w: World, r: Room, label: string) => {
  const tag = marker(label);
  const parent = await pageIn(w, r, 'Quarter close', `Quarter close ${tag}\n`);
  const first = await pageIn(w, r, 'Accruals', `Accruals ${tag}\n`, parent);
  const second = await pageIn(w, r, 'Forecast', `Forecast ${tag}\n`, parent);
  const restricted = await pageIn(w, r, 'Severance', `Severance ${tag}\n`, parent);
  await w.restrict(restricted, as(r.mona));

  return { tag, parent, first, second, restricted };
};

export function routeCases(w: World): Case[] {
  return [
    { id: 'R08', name: 'R08_every_kind_of_page_content_open_writes_one_entry_for_that_page', run: async () => {
      const r = await room(w);
      const tag = marker('r08');
      const doc = await pageIn(w, r, 'Budget memo', `Budget memo ${tag}\n`);
      const board = await pageIn(w, r, 'Whiteboard', '', r.space.id, 'board');
      const form = await pageIn(w, r, 'Intake form', '', r.space.id, 'form');
      const table = await pageIn(w, r, 'Vendor list', '', r.space.id, 'table');
      const base = await pageIn(w, r, 'Open work', '', r.space.id, 'base');
      await oneEntryEach(w, r, doc, [`/api/pages/${doc}`], { [`/api/pages/${doc}`]: tag }, 'doc');
      await oneEntryEach(w, r, board, [`/api/pages/${board}`], {}, 'board');
      await oneEntryEach(w, r, form, [`/api/pages/${form}`], {}, 'form');
      await oneEntryEach(w, r, table, [`/api/pages/${table}`, `/api/tables/${table}`, `/api/tables/${table}/rows`, `/api/tables/${table}/export?format=csv`], {}, 'table');
      await oneEntryEach(w, r, base, [`/api/pages/${base}`, `/api/pages/${base}/base`, `/api/pages/${base}/base/source`], {}, 'base');
    } },

    { id: 'R09', name: 'R09_an_admin_opening_a_historical_version_or_its_file_writes_one_entry_and_the_version_list_and_a_missing_version_write_none', run: async () => {
      const r = await room(w);
      const tag = marker('r09');
      const page = await pageIn(w, r, 'Contract draft', `Contract draft ${tag} v1\n`);
      w.ok(await w.http(`/api/pages/${page}`, 'PUT', { markdown: `Contract draft ${tag} v2\n` }, as(r.mona)), 'second version');
      let latest = 0;
      await expectNoReads(w, r, async () => {
        const list = await open(w, `/api/pages/${page}/history`, [], 'R09 version list');
        assert.ok(list.body.history.length >= 2, 'control: the page has two versions');
        latest = list.body.history[0].rev;
        const missing = await w.http(`/api/pages/${page}/history/99`, 'GET', undefined, as(w.admin));
        assert.equal(missing.status, 404, 'a version that does not exist answers 404');
        const missingFile = await w.http(`/api/pages/${page}/history/99/file`, 'GET', undefined, as(w.admin));
        assert.equal(missingFile.status, 404);
      }, 'R09 list and missing versions');
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/history/${latest}`, [`${tag} v2`], 'R09 newest version'), 'R09 version');
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/history/${latest - 1}`, [`${tag} v1`], 'R09 older version'), 'R09 older version');
      // A pdf page keeps a file per version.
      const pdf = await w.http(`/api/pages/${page}/export.pdf`, 'GET', undefined, as(r.mona));
      assert.equal(pdf.status, 200, 'harness: the stack renders a PDF');
      const filePage = w.ok(await w.upload(`/api/spaces/${r.space.slug}/file`, 'contract.pdf', pdf.bytes, as(r.mona)), 'upload a pdf page').id as string;
      await expectReads(w, r, [filePage], async () => {
        const wire = await w.http(`/api/pages/${filePage}/history/1/file`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, 'the historical file answers');
        assert.ok(wire.bytes.subarray(0, 4).toString() === '%PDF', 'the historical file is the pdf');
      }, 'R09 historical file');
      await expectReads(w, r, [filePage], () => open(w, `/api/pages/${filePage}/history/1`, [], 'R09 historical pdf version'), 'R09 historical pdf version');
    } },

    { id: 'R10', name: 'R10_markdown_docx_yaml_pdf_print_and_space_zip_exports_write_one_entry_per_included_page', run: async () => {
      const r = await room(w);
      const tag = marker('r10');
      const page = await pageIn(w, r, 'Annual report', `Annual report ${tag}\n`);
      await w.restrict(page, as(r.mona));
      const only = [page];
      await expectReads(w, r, only, () => open(w, `/api/pages/${page}/export.md`, [tag], 'md'), 'R10 md');
      await expectReads(w, r, only, () => open(w, `/api/pages/${page}/export.yaml`, [tag], 'yaml'), 'R10 yaml');
      await expectReads(w, r, only, () => open(w, `/api/pages/${page}/print`, [tag], 'print'), 'R10 print');
      await expectReads(w, r, only, async () => {
        const wire = await w.http(`/api/pages/${page}/export.docx`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, `docx export: ${wire.text.slice(0, 120)}`);
        assert.equal(wire.bytes.subarray(0, 2).toString(), 'PK', 'the docx is a zip container');
      }, 'R10 docx');
      await expectReads(w, r, only, async () => {
        const wire = await w.http(`/api/pages/${page}/export.pdf`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, `pdf export: ${wire.text.slice(0, 120)}`);
        assert.equal(wire.bytes.subarray(0, 4).toString(), '%PDF');
      }, 'R10 pdf');
      const second = await pageIn(w, r, 'Appendix', `Appendix ${tag}\n`);
      // Every new space holds the template home page index.md from creation; read its id from the space.
      const homeWire = await w.http(`/api/resolve?space=${r.space.slug}&path=index.md`, 'GET', undefined, as(w.admin));
      assert.equal(homeWire.status, 200, `the new space has a home page: ${homeWire.text.slice(0, 120)}`);
      const home = String(homeWire.body?.id);
      assert.ok(home && home !== 'undefined', 'the home page has an id');

      const fresh = await added(w, r, async () => {
        const wire = await w.http(`/api/admin/spaces/${r.space.slug}/export.zip`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, 'the space zip answers');
        assert.equal(wire.bytes.subarray(0, 2).toString(), 'PK');
      });

      assert.deepEqual(fresh.map((e) => e.resource).sort(), [r.space.id, home, page, second].sort(), 'the zip writes one entry for the space and one for each page in it, its home page included');
    } },

    { id: 'R12', name: 'R12_an_embed_writes_one_entry_and_the_public_site_routes_give_an_admin_no_restricted_page_and_no_entry', run: async () => {
      const r = await room(w);
      const tag = marker('r12');
      const page = await pageIn(w, r, 'Embedded note', `Embedded note ${tag}\n`);
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/embed`, [tag], 'embed'), 'R12 embed');
      // The public preview of a space that is not published is not an admin read path.
      await expectNoReads(w, r, async () => {
        for (const route of [`/api/public/spaces/${r.space.slug}/pages/${page}`, `/api/public/spaces/${r.space.slug}/pages/${page}/embed`]) {
          const wire = await w.http(route, 'GET', undefined, as(w.admin));
          assert.ok([401, 403, 404].includes(wire.status), `${route}: an unpublished space has no public site (got ${wire.status})`);
          assert.ok(!wire.text.includes(tag), `${route}: no content leaks through the public site`);
        }
      }, 'R12 unpublished public site');
      // On a published space a restricted page stays out of the public site, also for an admin.
      w.ok(await w.http(`/api/nodes/${r.space.id}/publication`, 'PUT', undefined, as(r.mona)), 'publish the space');
      const hidden = await pageIn(w, r, 'Board only', `Board only ${tag}\n`);
      await w.restrict(hidden, as(r.mona));
      await expectNoReads(w, r, async () => {
        for (const route of [`/api/public/spaces/${r.space.slug}/pages/${hidden}`, `/api/public/spaces/${r.space.slug}/pages/${hidden}/embed`]) {
          const wire = await w.http(route, 'GET', undefined, as(w.admin));
          assert.ok([401, 403, 404].includes(wire.status), `${route}: a restricted page is not on the public site (got ${wire.status})`);
        }
      }, 'R12 restricted page on the public site');
    } },

    { id: 'R14', name: 'R14_an_export_with_children_writes_one_entry_for_each_page_opened_only_by_admin_read_and_none_for_the_others', run: async () => {
      const r = await room(w);
      const { tag, parent, first, second, restricted } = await children(w, r, 'r14');
      // The admin holds a page grant on `second`: that page is read by grant, not by admin read.
      await w.grant(second, w.admin, 'viewer', 'user', as(r.mona));
      const adminOnly = [parent, first, restricted];
      await expectReads(w, r, adminOnly, async () => {
        const wire = await open(w, `/api/pages/${parent}/export.md?children=1`, [tag], 'md with children');

        for (const title of ['Accruals', 'Forecast', 'Severance']) assert.ok(wire.text.includes(title), `control: the export holds ${title}`);
      }, 'R14 md');
      await expectReads(w, r, adminOnly, () => open(w, `/api/pages/${parent}/export.yaml?children=1`, [tag], 'yaml with children'), 'R14 yaml');
      await expectReads(w, r, adminOnly, () => open(w, `/api/pages/${parent}/print?children=1`, [tag], 'print with children'), 'R14 print');
      await expectReads(w, r, adminOnly, async () => {
        const wire = await w.http(`/api/pages/${parent}/export.docx?children=1`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200);
      }, 'R14 docx');
      await expectReads(w, r, adminOnly, async () => {
        const wire = await w.http(`/api/pages/${parent}/export.pdf?children=1`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, `pdf export: ${wire.text.slice(0, 120)}`);
      }, 'R14 pdf');
      // Without children the export holds one page, so only that page is logged.
      await expectReads(w, r, [parent], async () => {
        const wire = await open(w, `/api/pages/${parent}/export.md`, [tag], 'md without children');
        assert.ok(!wire.text.includes('Accruals'), 'control: the export holds no child');
      }, 'R14 md without children');
    } },

    { id: 'R17', name: 'R17_reading_page_properties_as_an_admin_writes_one_entry', run: async () => {
      const r = await room(w);
      const tag = marker('r17');
      const page = await pageIn(w, r, 'Properties page', `Properties page ${tag}\n`);
      await w.restrict(page, as(r.mona));
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/properties`, [page], 'properties'), 'R17');
    } },
  ];
}
