// @vitest-environment jsdom
// FD-80 (docs/foldkit/shell-parity-failures-5.md): the Export panel.
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api';
import * as pageExport from '../../export/pageExport';
import { downloadBlob } from '../../../diagrams/download';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { h, labels, only, run, start, target } from './actions.steps';
import { ExportPanel } from './bellMount';
import { ExportPage } from './exportCommand';
import { desktopActionsView } from './actionsView';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

vi.mock('../../../diagrams/download', () => ({ downloadBlob: vi.fn() }));

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); });

const TABLE = { activeViewId: 'v-open', views: [{ id: 'v-open', name: 'Open' }, { id: 'v-all', name: 'All' }] };

const ONE_VIEW = { activeViewId: 'v-open', views: [{ id: 'v-open', name: 'Open' }] };

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => desktopActionsView(model, { locale: 'en', slot }, b) };

/** The panel's Mount answers by closing it, so a scene asserts first and lets the Mount end the panel last. */
const inPanel = (model: Model, ...steps: Parameters<typeof scene<Model, Message>> extends [unknown, ...infer Rest] ? Rest : never) => scene(sceneOf, given(model), ...steps,
  Mount.resolveAll([ExportPanel({ buttonId: 'header-action-export-desktop' }), Message.ExportClosed({ restoreFocus: false })]), Mount.expectEnded(ExportPanel({ buttonId: 'header-action-export-desktop' })));

const opened = (overrides: Parameters<typeof target>[0] = {}, ...more: Parameters<typeof run>[1][]) =>
  run(start({ actions: target(overrides) }), Message.ExportToggled({ placement: 'desktop' }), ...more);

const call = (args: Partial<Parameters<typeof ExportPage>[0]> = {}) => ExportPage({ pageId: 'page-runbook', format: 'md', children: false, view: null, path: 'ops/runbook.md', title: 'Deploy runbook', locale: 'en', ...args });

const result = (extra: object = {}) => ({ blob: new Blob(['x']), filename: 'runbook.md', pageCount: 7, truncation: null, ...extra });

describe('FD-80 the Export panel', () => {
  it('is absent on a file page, and its messages do nothing there', () => {
    const file = start({ actions: target({ fileActions: true }) });
    expect(labels(desktopActionsView(file, { locale: 'en', slot }, h))).not.toContain(text('export.button'));
    expect(run(file, Message.ExportToggled({ placement: 'desktop' })).model).toEqual(file);
    expect(run(file, Message.ExportRequested({ format: 'md' })).commands).toEqual([]);
  });

  it('every item is off while one export runs, and a second request sends nothing', () => {
    const running = opened({}, Message.ExportRequested({ format: 'pdf' }));
    expect(only(running.commands, 'HeaderExportPage')).toHaveLength(1);
    inPanel(running.model,
      sceneExpect(role('menuitem', { name: /Markdown/ })).toBeDisabled(), sceneExpect(role('menuitem', { name: /Word/ })).toBeDisabled(),
      sceneExpect(role('menuitem', { name: text('export.exporting') })).toBeDisabled(), sceneExpect(selector('[data-header-panel] input[type="checkbox"]')).toBeDisabled());
    expect(only(run(running.model, Message.ExportRequested({ format: 'md' })).commands, 'HeaderExportPage')).toEqual([]);
  });

  it('a clean export closes the panel', async () => {
    vi.spyOn(pageExport, 'fetchPageExport').mockResolvedValue(result());
    const running = opened({}, Message.ExportRequested({ format: 'md' }));
    const { message } = await runCommand(call());
    expect(message).toEqual(Message.ExportSettled({ pageId: 'page-runbook', outcome: { _tag: 'Clean' } }));
    expect(run(running.model, message).model.actions.exports).toMatchObject({ open: null, pending: null });
  });

  it('a truncated export keeps the panel open with its text', async () => {
    vi.spyOn(pageExport, 'fetchPageExport').mockResolvedValue(result({ truncation: { reason: 'pages', detail: 'limit 500' } }));
    const running = opened({}, Message.ExportRequested({ format: 'md' }));
    const { message } = await runCommand(call());
    const words = text('export.truncated.pages', { pages: 7 });
    const after = run(running.model, message).model;
    expect(after.actions.exports).toMatchObject({ open: 'desktop', pending: null, feedback: { tone: 'warning', text: words, detail: 'limit 500' } });
    inPanel(after, sceneExpect(selector('[role="alert"]')).toContainText(words));
  });

  it('a pdf the server cannot make says so with the unavailable text, and another failure does not', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(pageExport, 'fetchPageExport').mockRejectedValue(new ApiError(400, 'chromium is not installed'));
    expect((await runCommand(call({ format: 'pdf' }))).message).toEqual(Message.ExportSettled({ pageId: 'page-runbook', outcome: { _tag: 'Failed', text: text('export.pdfUnavailable') } }));
    vi.spyOn(pageExport, 'fetchPageExport').mockRejectedValue(new ApiError(500, 'boom'));
    const failed = (await runCommand(call({ format: 'pdf' }))).message;
    expect(failed).toMatchObject({ outcome: { _tag: 'Failed', text: expect.not.stringContaining('chromium') } });
    expect(JSON.stringify(failed)).not.toContain(text('export.pdfUnavailable'));
  });

  it('the view select shows only with more than one view, and starts at the active view each time the panel opens', () => {
    inPanel(opened({ table: TABLE }).model, sceneExpect(selector('[data-header-panel] select')).toExist());
    inPanel(opened({ table: ONE_VIEW }).model, sceneExpect(selector('[data-header-panel] select')).not.toExist());
    const picked = opened({ table: TABLE }, Message.ExportView({ value: 'v-all' }));
    expect(picked.model.actions.exports.viewId).toBe('v-all');
    const reopened = run(picked.model, Message.ExportToggled({ placement: 'desktop' }), Message.ExportToggled({ placement: 'desktop' }));
    expect(reopened.model.actions.exports.viewId).toBe('v-open');
  });

  it('a table export asks for the chosen view, and a page that is not a table asks for none', () => {
    const table = opened({ table: TABLE }, Message.ExportView({ value: 'v-all' }), Message.ExportRequested({ format: 'md' }));
    expect(only(table.commands, 'HeaderExportPage')[0]?.args).toMatchObject({ view: 'v-all' });
    expect(only(opened({}, Message.ExportRequested({ format: 'md' })).commands, 'HeaderExportPage')[0]?.args).toMatchObject({ view: null });
  });

  it('opening clears the warning of the last export', () => {
    const warned = opened({}, Message.ExportSettled({ pageId: 'page-runbook', outcome: { _tag: 'Truncated', text: 'cut', detail: null } }));
    expect(warned.model.actions.exports.feedback).not.toBeNull();
    const reopened = run(warned.model, Message.ExportToggled({ placement: 'desktop' }), Message.ExportToggled({ placement: 'desktop' }));
    expect(reopened.model.actions.exports.feedback).toBeNull();
  });

  it('asks the export endpoint for the format, the children and the chosen view, and saves the blob under the name that came back', async () => {
    const fetched = vi.spyOn(pageExport, 'fetchPageExport').mockResolvedValue(result({ filename: 'deploy-runbook.docx' }));
    const { message } = await runCommand(call({ format: 'docx', children: true, view: 'v-all' }));
    expect(fetched).toHaveBeenCalledWith('page-runbook', 'docx', { children: true, view: 'v-all' }, { path: 'ops/runbook.md', title: 'Deploy runbook' });
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'deploy-runbook.docx');
    expect(message).toMatchObject({ outcome: { _tag: 'Clean' } });
    await runCommand(call({ format: 'md' }));
    expect(fetched).toHaveBeenLastCalledWith('page-runbook', 'md', { children: false }, expect.anything());
  });

  it('a truncated export still saves the partial file, and a failure saves nothing and is logged for a support report', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(downloadBlob).mockClear();
    vi.spyOn(pageExport, 'fetchPageExport').mockResolvedValueOnce(result({ truncation: { reason: 'bytes' } }));
    await runCommand(call());
    expect(downloadBlob).toHaveBeenCalledTimes(1);
    vi.spyOn(pageExport, 'fetchPageExport').mockRejectedValueOnce(new ApiError(500, 'boom'));
    await runCommand(call());
    expect(downloadBlob).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('page export'), expect.anything());
  });
});
