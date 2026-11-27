// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { UploadAssetResponse } from '@shared/contracts';
import { attachFiles, attachments, uploadAsset, type AssetUploader } from './attachments';
import { insertConvertedHtml } from './uploads';
import { livePreviewConfig } from './live-preview';
import { captureSession, installSession, retireSession, UNAUTHORIZED_EVENT } from '../app/fk/session/unauthorized';
import { deferredResponse, jsonResponse } from '../app/fk/network.steps';
import { waitFor } from '@testing-library/react';

const stamp = { instance: 'upload-test', generation: 1 };

let uninstall = () => {};

const views: EditorView[] = [];

const asset = {
  sha256: 'de'.repeat(32),
  size: 3,
  filename: 'one.png',
  contentType: 'image/png',
  insertion: 'image',
  url: '/a/asset/one.png',
} satisfies UploadAssetResponse;

const file = () => new File(['one'], 'one.png', { type: 'image/png' });

function editor() {
  const view = new EditorView({
    state: EditorState.create({
      doc: '# Title\n\n',
      extensions: [livePreviewConfig(false, { space: 'docs', pagePath: 'title.md', pageId: 'page-1' }), attachments()],
    }),
    parent: document.body,
  });

  views.push(view);

  return view;
}

afterEach(() => {
  for (const view of views.splice(0)) if (view.dom.isConnected) view.destroy();
  uninstall();
  vi.unstubAllGlobals();
});

test('S3A2-143 current attachment 401 signals its captured generation and cancels the caller', async () => {
  const withdraw = vi.fn();
  uninstall = installSession(stamp, withdraw);
  const events = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, events);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'expired' }, 401)));

  try {
    await expect(uploadAsset('docs', 'page-1', file(), new AbortController().signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(withdraw).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledTimes(1);
    expect(events.mock.calls[0][0].detail).toEqual(stamp);
  } finally {
    window.removeEventListener(UNAUTHORIZED_EVENT, events);
  }
});

test('S3A2-143 an attachment 401 after identity replacement cannot withdraw the new principal', async () => {
  const old = installSession(stamp, () => {});
  const held = deferredResponse();
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(held.response));
  const upload = uploadAsset('docs', 'page-1', file(), new AbortController().signal);
  const rejected = expect(upload).rejects.toMatchObject({ name: 'AbortError' });
  const withdraw = vi.fn();
  uninstall = installSession({ instance: 'upload-test', generation: 2 }, withdraw);
  old();
  held.release(jsonResponse({ error: 'old session expired' }, 401));
  await rejected;
  expect(withdraw).not.toHaveBeenCalled();
  expect(captureSession()?.generation).toBe(2);
});

test('S3A2-142 an attachment body delayed across identity replacement cannot return an asset', async () => {
  const old = installSession(stamp, () => {});
  let release = (_: UploadAssetResponse) => {};

  const body = new Promise<UploadAssetResponse>((resolve) => {
    release = resolve;
  });

  const json = vi.fn(() => body);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json }));
  const upload = uploadAsset('docs', 'page-1', file(), new AbortController().signal);
  const rejected = expect(upload).rejects.toMatchObject({ name: 'AbortError' });
  await waitFor(() => expect(json).toHaveBeenCalledTimes(1));
  uninstall = installSession({ instance: 'upload-test', generation: 2 }, () => {});
  old();
  release(asset);
  await rejected;
});

for (const status of [200, 500])
  test(`S3A2-142 a retired editor ignores its real attachment upload ${status} and cannot start another upload`, async () => {
    uninstall = installSession(stamp, () => {});
    const held = deferredResponse();
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(held.response));
    const view = editor();
    const original = view.state.doc.toString();
    const work = attachFiles(view, [file()], original.length);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const pending = view.dom.textContent;
    retireSession(stamp);
    held.release(jsonResponse(status === 200 ? asset : { error: 'old failure' }, status));
    await work;
    await attachFiles(view, [file()], original.length);
    expect(view.state.doc.toString()).toBe(original);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(view.dom.querySelector('.sotai-editor__toast')).toBeNull();
    expect(view.dom.textContent).toBe(pending);
  });

for (const retire of ['session', 'editor'] as const)
  for (const outcome of ['success', 'failure'] as const)
    test(`S3A2-142 rich paste stops after first upload on ${retire} retirement (${outcome})`, async () => {
      uninstall = installSession(stamp, () => {});
      const view = editor();
      let release = (_: UploadAssetResponse) => {};

      let reject = (_: Error) => {};

      const held = new Promise<UploadAssetResponse>((resolve, fail) => {
        release = resolve;
        reject = fail;
      });

      const upload = vi.fn<AssetUploader>().mockReturnValue(held);
      const markdown = '![one](clipboard-one)\n![two](clipboard-two)';

      const work = insertConvertedHtml(
        view,
        {
          markdown,
          block: true,
          images: [
            { marker: 'clipboard-one', file: file() },
            { marker: 'clipboard-two', file: file() },
          ],
        },
        view.state.doc.length,
        view.state.doc.length,
        upload,
      );

      expect(upload).toHaveBeenCalledTimes(1);
      const inserted = view.state.doc.toString();

      if (retire === 'session') retireSession(stamp);
      else view.destroy();

      if (outcome === 'success') release(asset);
      else reject(new Error('late old upload failure'));
      await work;
      expect(upload).toHaveBeenCalledTimes(1);
      expect(view.state.doc.toString()).toBe(inserted);
      expect(view.dom.querySelector('.sotai-editor__toast')).toBeNull();
    });
