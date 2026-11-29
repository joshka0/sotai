import { fetchOnce, WriteOutcomeUnknownError } from '../app/api-transport';
import { t as appText } from '../app/i18n/register';
import { ExpectedPrincipalError } from '../app/expectedPrincipal';
/**
 * Attachments being uploaded into the open document (content ingest layer 1).
 *
 * Every selected, pasted or dropped file becomes one local pending item. Its
 * insertion point lives in this view's state and is mapped through every
 * change, local or remote (the Yjs binding dispatches remote edits as ordinary
 * transactions). The point is anchored to the character after it, or before
 * it at the end of the document: when an edit deletes that character, a full
 * replacement included, the item is cancelled and a late response inserts
 * nothing. Nothing of an upload is written to the shared document until the
 * server has committed the file; then one ordinary dispatch inserts the final
 * Markdown, so one undo removes it. Items, progress and file bytes stay in this
 * view's memory and end with it.
 */
import { Facet, MapMode, StateEffect, StateField, type Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, showPanel, type Panel, type ViewUpdate } from '@codemirror/view';
import type { UploadAssetResponse } from '@shared/contracts';
import { captureSession, captureSessionRevision, isCurrentSessionRevision, sessionSignal, signalUnauthorized } from '../app/fk/session/unauthorized';
import { t } from './i18n';
import { pageContextFacet } from './live-preview';
import { assetLinkTarget, lineInsertEdit, markdownFor } from './uploads';
import './attachments.css';

/** Uploads one file into a space, with the page it is for. Rejects with an UploadError. */
export type AssetUploader = (space: string, pageId: string, file: File, signal: AbortSignal) => Promise<UploadAssetResponse>;

/** A failed upload request: its HTTP status, or 0 when the connection failed. */
export class UploadError extends Error {
  constructor(readonly status: number) { super(`upload failed with ${status}`); }
}

const UPLOAD_TIMEOUT_MS = 10 * 60_000;

const PAGE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export const uploadAsset: AssetUploader = async (space, pageId, file, callerSignal) => {
  const stamp = captureSession();
  const revision = captureSessionRevision();
  const signal = stamp ? AbortSignal.any([callerSignal, sessionSignal(stamp)]) : callerSignal;

  const assertCurrent = () => {
    signal.throwIfAborted();

    if (!isCurrentSessionRevision(revision)) throw new DOMException('Session retired', 'AbortError');
  };

  assertCurrent();
  const body = new FormData();
  // The page id goes first: the server checks it before it reads the file.
  body.append('pageId', pageId);
  body.append('file', file, file.name);
  let response: Response;

  try {
    response = await fetchOnce(`/api/spaces/${encodeURIComponent(space)}/assets`, { method: 'POST', body, credentials: 'same-origin', signal });
  } catch (error) {
    if (signal.aborted || !isCurrentSessionRevision(revision) || error instanceof ExpectedPrincipalError || error instanceof WriteOutcomeUnknownError) throw error;
    throw new UploadError(0);
  }

  assertCurrent();

  if (response.status === 401) signalUnauthorized(stamp);
  assertCurrent();

  if (!response.ok) throw new UploadError(response.status);

  try {
    const result = (await response.json()) as UploadAssetResponse;
    assertCurrent();

    return result;
  } catch (error) {
    if (error instanceof TypeError) throw new WriteOutcomeUnknownError(error);
    throw error;
  }
};

type Status = 'uploading' | 'failed' | 'offline';

interface PendingUpload { id: string; name: string; pos: number; mode: MapMode; status: Status; reason?: string }

const added = StateEffect.define<PendingUpload>();

const changed = StateEffect.define<Pick<PendingUpload, 'id' | 'status' | 'reason'>>();

const dropped = StateEffect.define<string>();

function failureReason(error: unknown): string {
  if (error instanceof ExpectedPrincipalError) return appText('errors.expectedPrincipal');

  if (error instanceof WriteOutcomeUnknownError) return appText('errors.writeOutcomeUnknown');
  const status = error instanceof UploadError ? error.status : 0;

  if (status === 401) return t('upload.reason.session');

  if (status === 403 || status === 404) return t('upload.reason.access');

  if (status === 413) return t('upload.reason.size');

  if (status === 429) return t('upload.reason.rate');

  if (status >= 500) return t('upload.reason.storage');

  if (error instanceof DOMException && error.name === 'TimeoutError') return t('upload.reason.timeout');

  return t('upload.reason.connection');
}

/* ---------------------------------------------------------------- state -- */

const TITLE_LINE = /^#\s/;

const pendingField = StateField.define<readonly PendingUpload[]>({
  create: () => [],
  update(items, tr) {
    let next = items;

    if (tr.docChanged) {
      next = next.flatMap((item) => {
        const pos = tr.changes.mapPos(item.pos, 1, item.mode);

        return pos === null ? [] : [{ ...item, pos }];
      });
    }

    for (const effect of tr.effects) {
      if (effect.is(added)) next = [...next, effect.value];
      else if (effect.is(changed)) next = next.map((item) => (item.id === effect.value.id ? { ...item, ...effect.value } : item));
      else if (effect.is(dropped)) next = next.filter((item) => item.id !== effect.value);
    }

    return next;
  },
  provide: (field) => showPanel.from(field, (items) => (items.length ? (view) => attachmentPanel(view) : null)),
});

/* ----------------------------------------------------------- controller -- */

class Controller {
  private readonly revision = captureSessionRevision();
  private readonly files = new Map<string, File>();
  private readonly requests = new Map<string, AbortController>();
  private serial = 0;

  constructor(private readonly view: EditorView, private readonly upload: AssetUploader) {}

  update(update: ViewUpdate): void {
    // An item that a deletion removed from the state is cancelled: abort its request and forget its bytes.
    const live = new Set(update.state.field(pendingField).map((item) => item.id));

    for (const id of [...this.files.keys()]) if (!live.has(id)) this.forget(id);
  }

  destroy(): void {
    for (const id of [...this.files.keys()]) this.forget(id);
  }

  private forget(id: string): void {
    this.requests.get(id)?.abort();
    this.requests.delete(id);
    this.files.delete(id);
  }

  private item(id: string): PendingUpload | undefined {
    return this.view.state.field(pendingField, false)?.find((item) => item.id === id);
  }

  async start(files: readonly File[], at: number): Promise<void> {
    if (!isCurrentSessionRevision(this.revision)) return;
    const pos = Math.min(at, this.view.state.doc.length);
    const mode = pos < this.view.state.doc.length ? MapMode.TrackAfter : MapMode.TrackBefore;
    const { pageId } = this.view.state.facet(pageContextFacet);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

    const items = files.map((file): PendingUpload => {
      const id = `${Date.now().toString(36)}-${++this.serial}`;
      this.files.set(id, file);

      if (offline) return { id, name: file.name, pos, mode, status: 'offline', reason: t('upload.offline') };

      if (!PAGE_ID_RE.test(pageId)) return { id, name: file.name, pos, mode, status: 'failed', reason: t('upload.reason.unsaved') };

      return { id, name: file.name, pos, mode, status: 'uploading' };
    });

    this.view.dispatch({ effects: items.map((item) => added.of(item)) });
    const sent = items.map((item) => (item.status === 'uploading' ? this.send(item.id) : null));

    // Insert in the order the files were chosen, whatever order the responses arrive in.
    for (const [i, item] of items.entries()) if (sent[i]) await this.finish(item.id, sent[i]);
  }

  private send(id: string): Promise<UploadAssetResponse | { error: unknown }> {
    const file = this.files.get(id)!;
    const { space, pageId } = this.view.state.facet(pageContextFacet);
    const abort = new AbortController();
    this.requests.set(id, abort);
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(UPLOAD_TIMEOUT_MS)]);

    return this.upload(space, pageId, file, signal).catch((error: unknown) => ({ error }));
  }

  private async finish(id: string, sent: Promise<UploadAssetResponse | { error: unknown }>): Promise<void> {
    const result = await sent;
    this.requests.delete(id);
    const item = this.item(id);

    // Cancelled, removed by an edit, or the view is gone: a late response changes nothing.
    if (!isCurrentSessionRevision(this.revision) || !item || !this.view.dom.isConnected || !this.files.has(id)) return;

    if ('error' in result) {
      this.view.dispatch({ effects: changed.of({ id, status: 'failed', reason: failureReason(result.error) }) });

      return;
    }

    if (!this.view.state.facet(EditorView.editable)) {
      this.view.dispatch({ effects: changed.of({ id, status: 'failed', reason: t('upload.reason.access') }) });

      return;
    }

    const { pagePath } = this.view.state.facet(pageContextFacet);
    const markdown = markdownFor(item.name, assetLinkTarget(result, pagePath), result.insertion === 'image');
    this.files.delete(id);
    // Never split the page title: an item placed on the H1 goes below it.
    const line = this.view.state.doc.lineAt(item.pos);
    const at = line.number === 1 && TITLE_LINE.test(line.text) ? line.to : item.pos;
    this.view.dispatch({ changes: lineInsertEdit(line, at, markdown), effects: dropped.of(id), userEvent: 'input.paste' });
  }

  retry(id: string): void {
    if (!isCurrentSessionRevision(this.revision) || !this.files.has(id)) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.view.dispatch({ effects: changed.of({ id, status: 'offline', reason: t('upload.offline') }) });

      return;
    }

    this.view.dispatch({ effects: changed.of({ id, status: 'uploading', reason: undefined }) });
    void this.finish(id, this.send(id));
  }

  remove(id: string): void {
    this.forget(id);
    this.view.dispatch({ effects: dropped.of(id) });
  }
}

const controllerPlugin = ViewPlugin.define((view) => new Controller(view, view.state.facet(uploaderFacet)));

const uploaderFacet = Facet.define<AssetUploader, AssetUploader>({ combine: (values) => values[values.length - 1] ?? uploadAsset });

/** Starts uploading `files` for insertion at `at`. Returns when every file has been inserted, failed or been cancelled. */
export function attachFiles(view: EditorView, files: readonly File[], at: number): Promise<void> {
  const controller = view.plugin(controllerPlugin);

  return controller ? controller.start(files, at) : Promise.resolve();
}

/* ---------------------------------------------------------------- panel -- */

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'sotai-editor__attachment-action';
  element.textContent = label;
  element.addEventListener('click', onClick);

  return element;
}

function attachmentPanel(view: EditorView): Panel {
  const dom = document.createElement('div');
  dom.className = 'sotai-editor__attachments';
  const list = document.createElement('ul');
  list.setAttribute('aria-label', t('upload.listLabel'));
  // State changes are announced once each; transfer progress is not.
  const announcer = document.createElement('p');
  announcer.className = 'sr-only';
  announcer.setAttribute('aria-live', 'polite');
  dom.append(list, announcer);
  let shown = new Map<string, Status>();

  const render = () => {
    const controller = view.plugin(controllerPlugin);
    const items = view.state.field(pendingField);
    const next = new Map(items.map((item) => [item.id, item.status]));
    list.replaceChildren(...items.map((item) => {
      const row = document.createElement('li');
      row.dataset.testid = 'attachment-upload';
      row.className = 'sotai-editor__attachment';
      row.setAttribute('aria-label', item.name);
      const name = document.createElement('span');
      name.className = 'sotai-editor__attachment-name';
      name.textContent = item.name;
      const state = document.createElement('span');
      state.className = 'sotai-editor__attachment-state';
      state.textContent = item.status === 'uploading' ? t('upload.uploading') : item.reason ?? t('upload.reason.connection');
      row.append(name, state);

      if (item.status === 'uploading') row.append(button(t('upload.cancel'), () => controller?.remove(item.id)));
      else row.append(button(t('upload.retry'), () => controller?.retry(item.id)), button(t('upload.remove'), () => controller?.remove(item.id)));

      return row;
    }));
    const change = items.find((item) => shown.get(item.id) !== item.status);

    if (change) announcer.textContent = t('upload.announce', { name: change.name, state: change.status === 'uploading' ? t('upload.uploading') : change.reason ?? '' });
    shown = next;
  };

  render();

  return {
    dom,
    update(update) {
      if (update.startState.field(pendingField) !== update.state.field(pendingField)) render();
    },
  };
}

/** The pending-attachment state, its panel and its controller. `upload` replaces the network call in tests. */
export function attachments(upload?: AssetUploader): Extension {
  return [pendingField, controllerPlugin, upload ? uploaderFacet.of(upload) : []];
}
