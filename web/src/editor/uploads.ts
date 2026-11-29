/**
 * Pasting and dropping files into the page.
 *
 * Files go through the attachment pipeline (attachments.ts): a local pending
 * item per file, and one ordinary dispatch of the final Markdown once the server
 * has committed the file. Rich HTML paste converts the HTML first and then
 * uploads its embedded data-URL images through the same uploader.
 */
import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import type { UploadAssetResponse } from '@shared/contracts';
import { captureSession, captureSessionRevision, isCurrentSessionRevision, sessionSignal } from '../app/fk/session/unauthorized';
import { attachFiles, attachments, uploadAsset, type AssetUploader } from './attachments';
import { t } from './i18n';
import { liveModeFacet, pageContextFacet } from './live-preview';
import { showToast } from './toast';
import { formatLinkTarget, relativePath } from './paths';
import {
  convertClipboardHtml,
  htmlHasRichFormatting,
  isSotaiClipboardHtml,
  looksLikeMarkdown,
  type ConvertedClipboardHtml,
} from './html-paste';

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

/* ----------------------------------------------------------------- pure -- */

/** Filename without its extension, made safe to sit inside `![...]`. */
export function altTextFor(filename: string): string {
  const base = filename.replace(/\.[^./\\]+$/, '');
  return sanitizeLabel(base) || sanitizeLabel(filename) || 'image';
}

export function linkTextFor(filename: string): string {
  return sanitizeLabel(filename) || 'file';
}

function sanitizeLabel(text: string): string {
  return text.replace(/[[\]\\\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * The Markdown link destination to write into the page for an uploaded file.
 * A store-mode upload (no `path`) keeps the server's URL. A repo-mode upload is
 * written as a link RELATIVE to the page (`../assets/x.png` for a page at
 * `guides/setup.md`), so the image also renders on GitHub and travels with the
 * docs; Sotai resolves such links back to /files/<space>/... itself. Each path
 * component is URL-encoded (`#` and `%` are file-name characters, not URL
 * syntax), and a destination Markdown cannot take bare goes in angle brackets.
 */
export function assetLinkTarget(uploaded: string | Pick<UploadAssetResponse, 'url' | 'path'>, pagePath: string): string {
  if (typeof uploaded === 'string') return formatLinkTarget(uploaded);
  if (!uploaded.path) return formatLinkTarget(uploaded.url);
  const relative = relativePath(pagePath, uploaded.path).split('/').map((part) => (part === '..' ? part : encodeURIComponent(part))).join('/');
  return formatLinkTarget(relative);
}

/** The link target comes back ready to use (see assetLinkTarget); never rewrite it. */
export function markdownFor(filename: string, url: string, isImage: boolean): string {
  return isImage ? `![${altTextFor(filename)}](${url})` : `[${linkTextFor(filename)}](${url})`;
}

/**
 * Put `text` on a line of its own, adding only the newlines that are missing,
 * so an inserted image can be picked up as a block by live mode.
 */
export function lineInsertEdit(line: { from: number; text: string }, pos: number, text: string): TextEdit {
  const offset = pos - line.from;
  const before = line.text.slice(0, offset);
  const after = line.text.slice(offset);
  return {
    from: pos,
    to: pos,
    insert: `${before.trim() === '' ? '' : '\n'}${text}${after.trim() === '' ? '' : '\n'}`,
  };
}

/** Replace a rich-paste image marker after its data URL has been uploaded. */
export function replaceClipboardImageEdit(text: string, marker: string, url: string): TextEdit | null {
  if (!marker) return null;
  const at = text.indexOf(marker);
  if (at < 0) return null;
  if (url) return { from: at, to: at + marker.length, insert: url };

  // Failed upload: remove the whole markdown image rather than leaving a
  // broken custom-scheme URL in the page. The marker is unique and generated
  // by us, so the nearest `![` / following `)` is the exact image token.
  const from = text.lastIndexOf('![', at);
  const to = text.indexOf(')', at + marker.length);
  if (from < 0 || to < 0) return { from: at, to: at + marker.length, insert: '' };
  return { from, to: to + 1, insert: '' };
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

/* -------------------------------------------------------------- handling -- */

function pasteInsertEdit(
  view: EditorView,
  from: number,
  to: number,
  text: string,
  block: boolean,
): TextEdit {
  if (!block) return { from, to, insert: text };
  const before = view.state.doc.lineAt(from).text.slice(0, from - view.state.doc.lineAt(from).from);
  const endLine = view.state.doc.lineAt(to);
  const after = endLine.text.slice(to - endLine.from);
  return {
    from,
    to,
    insert: `${before.trim() ? '\n' : ''}${text}${after.trim() ? '\n' : ''}`,
  };
}

/** Insert converted HTML once, then resolve every embedded image in place. */
export async function insertConvertedHtml(
  view: EditorView,
  converted: ConvertedClipboardHtml,
  from: number,
  to: number,
  upload: AssetUploader,
): Promise<void> {
  if (!converted.markdown) return;
  const revision = captureSessionRevision();
  const { space, pagePath, pageId } = view.state.facet(pageContextFacet);
  view.dispatch({ changes: pasteInsertEdit(view, from, to, converted.markdown, converted.block) });

  for (const image of converted.images) {
    if (!isCurrentSessionRevision(revision) || !view.dom.isConnected) return;
    let url = '';
    try {
      url = assetLinkTarget(await upload(space, pageId, image.file, AbortSignal.timeout(10 * 60_000)), pagePath);
    } catch {
      if (!isCurrentSessionRevision(revision) || !view.dom.isConnected) return;
      showToast(view, t('upload.failed', { name: image.file.name }));
    }
    if (!isCurrentSessionRevision(revision) || !view.dom.isConnected) return;
    const edit = replaceClipboardImageEdit(view.state.doc.toString(), image.marker, url);
    if (edit) view.dispatch({ changes: edit });
  }
}

/**
 * Slash-menu entry point: ask for files, then run the same upload pipeline that
 * paste and drop use. Cancelling the dialog inserts nothing.
 */
export function pickImageFiles(view: EditorView): void {
  const stamp = captureSession();
  const revision = captureSessionRevision();
  const signal = stamp ? sessionSignal(stamp) : undefined;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.opacity = '0';
  document.body.appendChild(input);

  const cleanup = () => { signal?.removeEventListener('abort', cleanup); input.remove(); };
  if (signal?.aborted) { cleanup(); return; }
  signal?.addEventListener('abort', cleanup, { once: true });
  input.addEventListener('cancel', cleanup);
  input.addEventListener('change', () => {
    const chosen = filesFrom(input.files);
    cleanup();
    if (!isCurrentSessionRevision(revision) || !view.dom.isConnected || chosen.length === 0) return;

    // `accept` is a hint, not a guarantee: most pickers let you override it.
    const images = chosen.filter(isImageFile);
    if (images.length < chosen.length) {
      showToast(view, t('upload.onlyImages'));
    }
    if (images.length === 0) return;

    view.focus();
    void attachFiles(view, images, view.state.selection.main.head);
  });

  input.click();
}

function filesFrom(list: FileList | null | undefined): File[] {
  return list ? Array.from(list) : [];
}

function hasFiles(transfer: DataTransfer | null): boolean {
  return !!transfer && Array.from(transfer.types).includes('Files');
}

function hasText(transfer: DataTransfer | null): boolean {
  return !!transfer && (transfer.getData('text/plain') !== '' || transfer.getData('text/html') !== '');
}

/**
 * Paste and drop handling. Pasted images become attachments, and so do other
 * pasted files when the clipboard carries no text: a copied spreadsheet cell
 * keeps its text paste. Dropped files are all attached; non-images become links.
 */
export function assetUploads(upload: AssetUploader = uploadAsset): Extension {
  return [attachments(upload), EditorView.domEventHandlers({
    paste(event, view) {
      const files = filesFrom(event.clipboardData?.files);
      const images = files.filter(isImageFile);
      // An image file wins over the HTML/text twins that describe the same image.
      const chosen = images.length > 0 ? images : hasText(event.clipboardData) ? [] : files;
      if (chosen.length > 0) {
        event.preventDefault();
        void attachFiles(view, chosen, view.state.selection.main.head);
        return true;
      }

      // Google Docs (and most rich editors) put formatting in text/html. Docs
      // also embeds copied images as data URLs rather than File objects, so the
      // file-only branch above can never see them.
      const html = event.clipboardData?.getData('text/html') ?? '';
      if (!html) return false;
      // "Source" is a plain-text editor: whatever the clipboard's HTML twin
      // says, the user wants the raw text. And in live mode, text that already
      // reads as markdown must be pasted verbatim — turndown would escape it.
      if (!view.state.facet(liveModeFacet)) return false;
      // Copied out of Sotai's own Live edit: `text/plain` IS the markdown.
      if (isSotaiClipboardHtml(html) && (event.clipboardData?.getData('text/plain') ?? '') !== '') return false;
      // Google Docs' plain-text list/link markup also "looks like markdown",
      // but its HTML twin carries real formatting (links, bold, lists…) that
      // plain text can't — only skip the HTML conversion when the HTML has
      // nothing worth converting.
      const plain = event.clipboardData?.getData('text/plain') ?? '';
      if (looksLikeMarkdown(plain) && !htmlHasRichFormatting(html)) return false;
      let converted: ConvertedClipboardHtml | null = null;
      try {
        converted = convertClipboardHtml(html);
      } catch {
        // Conversion is an enhancement. If malformed clipboard HTML defeats
        // it, leave the event untouched and CodeMirror will paste text/plain.
        return false;
      }
      if (!converted?.markdown) return false;
      event.preventDefault();
      const { from, to } = view.state.selection.main;
      void insertConvertedHtml(view, converted, from, to, upload);
      return true;
    },

    // Without preventDefault here the browser navigates to the dropped file.
    dragover(event) {
      if (hasFiles(event.dataTransfer)) event.preventDefault();
      return false;
    },

    drop(event, view) {
      const files = filesFrom(event.dataTransfer?.files);
      if (files.length === 0) return false;
      event.preventDefault();
      const at =
        view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head;
      void attachFiles(view, files, at);
      return true;
    },
  })];
}
