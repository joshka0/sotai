// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { uploadAsset } from './attachments';
import { WriteOutcomeUnknownError } from '../app/api-transport';
import { installSession } from '../app/fk/session/unauthorized';

let uninstall = () => {};

afterEach(() => { uninstall(); vi.unstubAllGlobals(); });

test.each(['transport', 'body'] as const)('upload preserves an unknown outcome after %s loss', async loss => {
  uninstall = installSession({ instance: 'upload-regression', generation: 1 }, () => {}, 'owner');
  const network = new TypeError('response lost');

  const fetch = vi.fn(async () => {
    if (loss === 'transport') throw network;
    const response = new Response('{}', { status: 200 });
    response.json = async () => { throw network; };

    return response;
  });

  vi.stubGlobal('fetch', fetch);
  await expect(uploadAsset('docs', 'page', new File(['bytes'], 'file.txt'), new AbortController().signal))
    .rejects.toBeInstanceOf(WriteOutcomeUnknownError);
  expect(fetch).toHaveBeenCalledTimes(1);
});
