// FAILURES.md items 31 and 33: restoring an earlier version; OCR finishing late.

import assert from 'node:assert/strict';
import { type World, token } from './client.ts';
import { type Case, NotExpressed } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { makeKind, kindConverges } from './kinds.ts';

/** The revision of the page whose stored body holds `word` and not `not`. */
async function revWith(w: World, id: string, word: string, not: string) {
  const history = w.ok(await w.http(`/api/pages/${id}/history`, 'GET', undefined, w.auth()), 'history').history as Array<{ rev: number }>;

  for (const { rev } of history) {
    const body = String(w.ok(await w.http(`/api/pages/${id}/history/${rev}`, 'GET', undefined, w.auth()), 'read version').body);

    if (body.includes(word) && !body.includes(not)) return rev;
  }

  assert.fail(`no version of ${id} holds "${word}" without "${not}"`);
}

const restore = async (w: World, id: string, rev: number) => w.ok(await w.http(`/api/pages/${id}/restore/${rev}`, 'POST', {}, w.auth()), `restore rev ${rev}`);

export function versionCases(w: World): Case[] {
  return [
    { id: 'P31', name: 'P31_restore_of_an_earlier_document_version_leaves_an_index_that_matches_it', run: async () => {
      const space = await w.space('Restore doc');
      const [a, b] = [token(), token()];
      const page = await w.create(space, 'Versioned doc', docBody(a, { headings: 3 }));
      w.ok((await w.save(page.id, docBody(b, { headings: 6 }))).wire, 'second version');
      await w.converges(page.id, { absentWords: [`zq${a}`] });
      await restore(w, page.id, await revWith(w, page.id, `zq${a}`, `zq${b}`));
      await w.converges(page.id, { absentWords: [`zq${b}`] }, 90_000, 'restored doc');
      await w.converges(page.id, { absentWords: [`zq${b}`], clean: true }, 90_000, 'restored doc is clean');
    } },
    { id: 'P31', name: 'P31_restore_of_an_earlier_table_version_leaves_an_index_that_matches_it', run: async () => {
      const space = await w.space('Restore table');
      const table = await makeKind(w, space, 'table', 'Versioned table');
      // Not the title token: search finds a title by a similar word (a partial or misspelled one), so `zq<title token>` would still find the page.
      const oldWord = `zq${token('o')}`;
      const newWord = `zq${token('n')}`;
      const rows = w.ok(await w.http(`/api/tables/${table.id}/rows`, 'GET', undefined, w.auth()), 'rows').rows as Array<{ id: string }>;
      w.ok(await w.http(`/api/tables/${table.id}/rows/${rows[0].id}`, 'PATCH', { values: { item: `Row ${oldWord}` } }, w.auth()), 'first row text');
      w.ok(await w.http(`/api/tables/${table.id}/rows/${rows[0].id}`, 'PATCH', { values: { item: `Row ${newWord}` } }, w.auth()), 'change the row');
      await kindConverges(w, table, { found: [newWord], absent: [oldWord] }, 90_000, 'before the restore');
      await restore(w, table.id, await revWith(w, table.id, oldWord, newWord));
      await kindConverges(w, table, { found: [oldWord], absent: [newWord] }, 90_000, 'restored table');
      await kindConverges(w, table, { found: [oldWord], absent: [newWord], clean: true }, 90_000, 'restored table');
    } },
    { id: 'P31', name: 'P31_restore_of_an_earlier_form_version_leaves_an_index_that_matches_it', run: async () => {
      const space = await w.space('Restore form');
      const form = await makeKind(w, space, 'form', 'Versioned form');
      const [a, b] = [`zq${token('a')}`, `zq${token('b')}`];
      w.ok(await w.http(`/api/pages/${form.id}/rename`, 'POST', { title: `Intake ${a}` }, w.auth()), 'first title');
      w.ok(await w.http(`/api/pages/${form.id}/rename`, 'POST', { title: `Intake ${b}` }, w.auth()), 'second title');
      await kindConverges(w, form, { found: [b], absent: [a] }, 90_000, 'before the restore');
      await restore(w, form.id, await revWith(w, form.id, a, b));
      await kindConverges(w, form, { found: [a], absent: [b] }, 90_000, 'restored form');
      await kindConverges(w, form, { found: [a], absent: [b], clean: true }, 90_000, 'restored form');
    } },
    { id: 'P31', name: 'P31_restore_of_an_earlier_base_version_leaves_an_index_that_matches_it', run: async () => {
      const space = await w.space('Restore base');
      const base = await makeKind(w, space, 'base', 'Versioned base');
      const source = w.ok(await w.http(`/api/pages/${base.id}/base/source`, 'GET', undefined, w.auth()), 'base source');
      const changed = structuredClone(source.config);
      const marker = `Renamed${token('v')}`;
      changed.views[0].name = marker;
      w.ok(await w.http(`/api/pages/${base.id}/base`, 'PUT', { etag: source.etag, config: changed }, w.auth()), 'edit the base');
      await kindConverges(w, base, { found: [base.t] }, 90_000, 'before the restore');
      await restore(w, base.id, await revWith(w, base.id, 'Everything', marker));
      await kindConverges(w, base, { found: [base.t] }, 90_000, 'restored base');
      await kindConverges(w, base, { found: [base.t], clean: true }, 90_000, 'restored base');
      assert.ok(!(await w.content(base.id)).body.includes(marker), 'the restored base holds the earlier view');
    } },
    { id: 'P33', name: 'P33_late_ocr_of_a_replaced_pdf_never_indexes_the_old_text', run: async () => {
      throw new NotExpressed('OCR needs an S3 asset store, tesseract and rendered scan images; this gate runs on the default asset backend and does not build them. See the report.');
    } },
  ];
}
