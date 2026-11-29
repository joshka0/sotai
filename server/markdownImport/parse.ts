/**
 * Parses Markdown import pages off the event loop, in the import parser's own
 * worker (offThread.ts). A parse step can take seconds on a link-heavy
 * paragraph and cannot be cut, so an aborted deadline stops the parse by
 * terminating the worker; the next parse starts a new one.
 */
import type { Root } from 'mdast';
import { OffThreadWorker } from '../offThread.js';

const importParser = new OffThreadWorker<string, Root>(new URL('./parseWorker.ts', import.meta.url));

/** The mdast of an import page. An aborted `deadline` rejects with its reason and stops the parse. */
export function parseOffThread(body: string, deadline: AbortSignal): Promise<Root> {
  return importParser.run(body, deadline);
}
