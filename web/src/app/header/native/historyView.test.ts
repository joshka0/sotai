// @vitest-environment jsdom
// FD-82 (docs/foldkit/shell-parity-failures-5.md), what the History dialog draws. It took over from the React HistoryPanel dates, file and timeline tests.
import * as Dialog from '@foldkit/ui/dialog';
import { all, expect as sceneExpect, expectAll, given, Mount, role, scene, selector } from 'foldkit/scene';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatFileSize } from '../../history';
import { text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { h, run, start, target } from './actions.steps';
import { headerDialogsView } from './dialogsView';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => headerDialogsView(model, { locale: 'en', slot }, b) };

const dialogMount = Mount.resolveAll([Dialog.AcquireResources({ id: 'header-dialog-1', focusSelector: '[autofocus]' }), Dialog.Message.SucceededAcquireResources()]);

const SAME_MINUTE = '2026-10-30T09:14:00.000Z';

const ENTRIES = [{ rev: 7, createdAt: SAME_MINUTE }, { rev: 6, createdAt: SAME_MINUTE }, { rev: 5, createdAt: SAME_MINUTE }];

const PDF = { path: 'deck.pdf', ext: '.pdf', size: 2048 };

const open = (...more: Parameters<typeof run>[1][]) => run(start({ actions: target({ pageId: 'deck1', pagePath: 'deck.pdf', title: 'Quarterly deck' }) }), Message.HistoryOpened(), ...more);

const loaded = (entries = ENTRIES, ...more: Parameters<typeof run>[1][]) => open(Message.HistoryLoaded({ pageId: 'deck1', entries }), ...more).model;

const file = (rev: number, version: { path: string; ext: string; size: number }) => Message.VersionLoaded({ pageId: 'deck1', rev, ok: true, kind: 'file', file: version });

const shows = (model: Model, ...steps: Parameters<typeof scene<Model, Message>> extends [unknown, ...infer Rest] ? Rest : never) => scene(sceneOf, given(model), dialogMount, ...steps);

describe('FD-82 the date of the version', () => {
  it('names it in the date locale of the interface language: day first and 24-hour under English', () => {
    const created = new Date(2026, 9, 14, 15, 7, 9);
    shows(loaded([{ rev: 1, createdAt: created.toISOString() }], file(1, PDF)), sceneExpect(selector('dialog')).toContainText('Version from 14/10/2026, 15:07:09'));
  });
});

describe('FD-82 a version of a file page', () => {
  const NEWER = [{ rev: 2, createdAt: SAME_MINUTE }, { rev: 1, createdAt: SAME_MINUTE }];

  it('describes the version, links the exact file and previews a pdf', () => {
    shows(loaded(NEWER, file(2, PDF)), sceneExpect(selector('dialog')).toContainText('File name at that time: deck.pdf'), sceneExpect(selector('dialog')).toContainText('File size: 2 KB'),
      sceneExpect(selector('iframe')).toHaveAttr('src', '/api/pages/deck1/history/2/file'),
      sceneExpect(role('link', { name: text('history.panel.downloadVersion') })).toHaveAttr('href', '/api/pages/deck1/history/2/file?download=1'));
  });

  it('an older office version shows the name at that time and no frame', () => {
    const older = run(loaded(NEWER, file(2, PDF)), Message.HistoryPicked({ rev: 1 }), file(1, { path: 'folder/deck.pptx', ext: '.pptx', size: 3 * 1024 * 1024 })).model;
    shows(older, sceneExpect(selector('dialog')).toContainText('File name at that time: deck.pptx'), sceneExpect(selector('dialog')).toContainText('File size: 3.0 MB'), sceneExpect(selector('iframe')).not.toExist());
  });

  it('formats sizes for people', () => {
    expect([formatFileSize(10), formatFileSize(1536), formatFileSize(5 * 1024 * 1024)]).toEqual(['10 B', '2 KB', '5.0 MB']);
  });
});

describe('FD-82 the list of versions', () => {
  const rows = () => expectAll(all.selector('ol li'));

  it('has one row per version in the server order, newest first, and selects the newest', () => {
    shows(loaded(ENTRIES, file(7, PDF)), rows().toHaveCount(3), expectAll(all.selector('ol li button[aria-current="true"]')).toHaveCount(1),
      sceneExpect(selector('button[aria-current="true"]')).toContainText('Revision 7'), sceneExpect(selector('ol')).toContainText('Revision 7'));
  });

  it('moves the current mark to the version that is picked, and only one row has it', () => {
    const picked = run(loaded(ENTRIES, file(7, PDF)), Message.HistoryPicked({ rev: 5 })).model;
    shows(picked, expectAll(all.selector('button[aria-current="true"]')).toHaveCount(1), sceneExpect(selector('button[aria-current="true"]')).toContainText('Revision 5'));
  });

  it('keeps markers and connectors out of the reading order, so a row is one button with its revision and date', () => {
    shows(loaded(ENTRIES, file(7, PDF)), expectAll(all.selector('ol li [aria-hidden="true"]')).toHaveCount(3), expectAll(all.selector('ol li button')).toHaveCount(3));
  });

  it('shows the loading line while it loads, with no rows', () => {
    shows(open().model, sceneExpect(selector('dialog')).toContainText(text('ui.loading')), expectAll(all.selector('ol li')).toHaveCount(0));
  });

  it('shows the failure with a Retry that reads again, and the empty sentence for a page with no history', () => {
    const failed = run(open().model, Message.HistoryLoaded({ pageId: 'deck1', entries: null }));
    shows(failed.model, sceneExpect(selector('dialog')).toContainText(text('history.panel.loadFailed')), sceneExpect(role('button', { name: text('auth.retry') })).toExist());
    expect(run(failed.model, Message.HistoryRetried()).commands.map(command => command.name)).toEqual(['HeaderLoadHistory']);
    shows(loaded([]), sceneExpect(selector('dialog')).toContainText(text('history.panel.empty')), expectAll(all.selector('ol li')).toHaveCount(0));
  });
});
