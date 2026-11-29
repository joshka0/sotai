// R11, R15, R16: file and attachment reads. An admin-only file read writes one
// entry on the space with the file path, every time (rule 107 and the operator
// decisions of 2026-10-29: no deduplication, unreferenced files included).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { type World, type Person, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, expectReads, expectNoReads, type Room } from './helpers.ts';

const PNG_HEAD = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex');

/** A room whose images are stored in the repository, so they are served by `/files/:space/*`. */
async function fileRoom(w: World): Promise<Room> {
  const r = await room(w, 'Files');
  w.ok(await w.http(`/api/spaces/${r.space.slug}/asset-mode`, 'PUT', { assetMode: 'repo' }, as(r.mona)), 'store images in the repository');

  return r;
}

async function image(w: World, r: Room, name: string): Promise<{ path: string; url: string; bytes: Buffer }> {
  const bytes = Buffer.concat([PNG_HEAD, randomBytes(16)]);
  const body = w.ok(await w.upload(`/api/spaces/${r.space.slug}/assets`, name, bytes, as(r.mona)), `upload ${name}`);
  assert.ok(String(body.url).startsWith('/files/'), `harness: the image is served by /files (got ${body.url})`);

  return { path: body.path, url: body.url, bytes };
}

async function read(w: World, url: string, who: Person | undefined, bytes: Buffer, label: string) {
  const wire = await w.http(url, 'GET', undefined, who ? as(who) : {});
  assert.equal(wire.status, 200, `${label}: ${url} answers 200, got ${wire.status}`);
  assert.ok(wire.bytes.equals(bytes), `${label}: the answer is the file`);
}

export function fileCases(w: World): Case[] {
  return [
    { id: 'R11', name: 'R11_a_file_page_download_and_a_page_attachment_download_each_write_one_entry', run: async () => {
      const r = await fileRoom(w);
      const tag = marker('r11');
      const source = await pageIn(w, r, 'Source text', `Source text ${tag}\n`);
      const pdf = await w.http(`/api/pages/${source}/export.pdf`, 'GET', undefined, as(r.mona));
      assert.equal(pdf.status, 200, 'harness: the stack renders a PDF');
      const filePage = w.ok(await w.upload(`/api/spaces/${r.space.slug}/file`, 'handbook.pdf', pdf.bytes, as(r.mona)), 'upload a pdf page').id as string;
      await w.restrict(filePage, as(r.mona));
      await expectReads(w, r, [filePage], async () => {
        const wire = await w.http(`/api/pages/${filePage}/file`, 'GET', undefined, as(w.admin));
        assert.equal(wire.status, 200, 'the file page download answers');
        assert.equal(wire.bytes.subarray(0, 4).toString(), '%PDF');
      }, 'R11 file page download');
      const shot = await image(w, r, 'diagram.png');
      const note = await pageIn(w, r, 'Diagram note', `![diagram](${shot.path}) ${tag}\n`);
      await w.restrict(note, as(r.mona));
      await expectReads(w, r, [r.space.id], () => read(w, shot.url, w.admin, shot.bytes, 'R11 attachment'), 'R11 attachment', shot.path);
    } },

    { id: 'R15', name: 'R15_an_admin_only_file_read_writes_one_entry_with_actor_time_space_and_path_also_for_an_unreferenced_file', run: async () => {
      const r = await fileRoom(w);
      const tag = marker('r15');
      const shot = await image(w, r, 'org-chart.png');
      const loose = await image(w, r, 'loose-scan.png');
      const page = await pageIn(w, r, 'Org chart', `![org](${shot.path}) ${tag}\n`);
      await w.restrict(page, as(r.mona));
      const stranger = await w.person('stranger');
      const refusal = await w.http(shot.url, 'GET', undefined, as(stranger));
      assert.ok([401, 403, 404].includes(refusal.status), `control: a user with no grant cannot read the file of the restricted page (got ${refusal.status})`);
      await expectReads(w, r, [r.space.id], () => read(w, shot.url, w.admin, shot.bytes, 'R15 referenced'), 'R15 referenced file', shot.path);
      await expectReads(w, r, [r.space.id], () => read(w, loose.url, w.admin, loose.bytes, 'R15 unreferenced'), 'R15 unreferenced file', loose.path);
      await expectNoReads(w, r, async () => {
        const missing = await w.http(`/files/${r.space.slug}/assets/not-there.png`, 'GET', undefined, as(w.admin));
        assert.equal(missing.status, 404, 'a file that does not exist answers 404');
      }, 'R15 missing file');
    } },

    { id: 'R16', name: 'R16_a_file_read_allowed_by_a_grant_publication_or_share_link_writes_no_entry_and_repeated_admin_only_reads_are_all_logged', run: async () => {
      const r = await fileRoom(w);
      const tag = marker('r16');
      // Repeated admin-only reads: one entry each.
      const secret = await image(w, r, 'payroll.png');
      const closed = await pageIn(w, r, 'Payroll', `![payroll](${secret.path}) ${tag}\n`);
      await w.restrict(closed, as(r.mona));

      const fresh = await expectReads(w, r, Array(3).fill(r.space.id), async () => {
        for (let i = 0; i < 3; i++) await read(w, secret.url, w.admin, secret.bytes, `R16 repeat ${i + 1}`);
      }, 'R16 repeated reads', secret.path);

      assert.equal(new Set(fresh.map((e) => `${e.actor}|${e.path}`)).size, 1, 'the three entries are the same actor and file: none is dropped as a duplicate');
      // A file of a page that the admin reads by a page grant.
      const granted = await image(w, r, 'roster.png');
      const rosterPage = await pageIn(w, r, 'Roster', `![roster](${granted.path}) ${tag}\n`);
      await w.restrict(rosterPage, as(r.mona));
      await w.grant(rosterPage, w.admin, 'viewer', 'user', as(r.mona));
      await expectNoReads(w, r, () => read(w, granted.url, w.admin, granted.bytes, 'R16 granted'), 'R16 file of a page the admin holds a grant on');
      // A file of a published page, read by the admin in a browser session.
      const shown = await image(w, r, 'logo.png');
      await pageIn(w, r, 'About us', `![logo](${shown.path}) ${tag}\n`);
      w.ok(await w.http(`/api/nodes/${r.space.id}/publication`, 'PUT', undefined, as(r.mona)), 'publish the space');
      await expectNoReads(w, r, async () => {
        await read(w, shown.url, w.admin, shown.bytes, 'R16 published file with admin session');
        await read(w, shown.url, undefined, shown.bytes, 'R16 published file anonymous');
      }, 'R16 file of a published page');
      // A file of a page shared by link.
      const linked = await image(w, r, 'offer.png');
      const offerPage = await pageIn(w, r, 'Offer letter', `![offer](${linked.path}) ${tag}\n`);
      await w.restrict(offerPage, as(r.mona));
      const link = w.ok(await w.http(`/api/nodes/${offerPage}/share-links`, 'POST', {}, as(r.mona)), 'share link').token as string;
      await expectNoReads(w, r, async () => {
        await read(w, `${linked.url}?share=${link}`, undefined, linked.bytes, 'R16 share link anonymous');
        await read(w, `${linked.url}?share=${link}`, w.admin, linked.bytes, 'R16 share link with admin session');
      }, 'R16 file read through a share link');
    } },
  ];
}
