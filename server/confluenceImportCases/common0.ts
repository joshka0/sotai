import { textPage } from '../content/fixture.js';
import * as http from "node:http";
import * as path from "node:path";
import { ulid } from "ulidx";
import type { AddressInfo } from "node:net";
import * as storage from "../fixture.js";
import { type PageConversionContext } from "../confluenceImport.js";


/** A no-op context for tests that don't care about link/image resolution. */
export const NOOP_CTX: PageConversionContext = { resolveLink: () => undefined, resolveImage: () => undefined };


/** Polls `check` until it returns true or `timeoutMs` elapses. */
export async function pollUntil(check: () => boolean | Promise<boolean>, timeoutMs = 10_000, intervalMs = 100): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
}


/**
 * Spins a real, minimal local Confluence-shaped server for ONE page (no
 * children, no attachments) — enough to exercise startImportJob's full
 * happy path with no real network access. `authHeaders` records every
 * incoming request's raw Authorization header (round 22b's own tests use
 * this to prove a resolved credential's decrypted token was ACTUALLY sent,
 * not just returned by resolveImportAuth) — additive, unused by the
 * pre-existing tests below.
 */
export function startMockConfluence(pageId: string, title: string, exportHtml: string): Promise<{ base: string; server: http.Server; authHeaders: string[] }> {
  return new Promise((resolve) => {
    const authHeaders: string[] = [];

    const server = http.createServer((req, res) => {
      authHeaders.push(req.headers.authorization ?? '');
      const url = new URL(req.url ?? '/', 'http://internal');
      res.setHeader('Content-Type', 'application/json');

      if (url.pathname === `/wiki/rest/api/content/${pageId}/child/page`) {
        res.end(JSON.stringify({ results: [], size: 0 }));
      } else if (url.pathname === `/wiki/rest/api/content/${pageId}/child/attachment`) {
        res.end(JSON.stringify({ results: [] }));
      } else if (url.pathname === `/wiki/rest/api/content/${pageId}`) {
        res.end(JSON.stringify({ id: pageId, title, ancestors: [], body: { export_view: { value: exportHtml } } }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ message: `mock: no handler for ${url.pathname}` }));
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ base: `http://127.0.0.1:${port}`, server, authHeaders });
    });
  });
}


/** Writes a page file straight into a space's working tree and indexes it (a page "created outside Sotai"). */
export async function writeIndexedPage(slug: string, relPath: string, title: string): Promise<void> {
  await textPage(slug,relPath,`# ${title}\n`);
}


// ---------------------------------------------------------------------------
// The "import Confluence properly" round. Every fixture string below is
// VERBATIM markup from a real Confluence page (captured under
// .qa/imp/, which is not committed — hence inlined here rather than read from
// disk), trimmed to the smallest excerpt that still reproduces the defect.
// ---------------------------------------------------------------------------

/** Page 1651081222 "Widget 2.0": a `jira` macro whose applink is down. */
export const JIRA_EXPORT_HTML =
  '<ul><li><p>multi-scenario widget<span class="aui-message aui-message-warning jim-error-message jim-error-message-single">\n' +
  '        <span class="icon-in-pdf"></span>\n     Unable to render Jira issues macro, execution error.\n    </span>\n </p></li></ul>';

export const JIRA_STORAGE_XML =
  '<p>multi-scenario widget<ac:structured-macro ac:name="jira" ac:schema-version="1" ac:macro-id="00000000-0000-4000-8000-000000000001">' +
  '<ac:parameter ac:name="key">PROJ-37</ac:parameter><ac:parameter ac:name="serverId">00000000-0000-4000-8000-000000000000</ac:parameter>' +
  '<ac:parameter ac:name="server">System Jira</ac:parameter></ac:structured-macro></p>';


/** A real on-prem page: an `atlassian-*` emoticon the
 *  on-prem renderer drops entirely — note it is simply ABSENT from the export. */
export const EMOTICON_EXPORT_HTML = '<p><strong> Problems the team sees (and proposed solutions)</strong></p>';

export const EMOTICON_STORAGE_XML =
  '<p><ac:emoticon ac:name="warning" ac:emoji-id="atlassian-warning" /><strong> Problems the team sees (and proposed solutions)</strong></p>';

