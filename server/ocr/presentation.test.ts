import { beforeAll, afterAll, expect, it } from 'vitest';
import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setUpTestSchema } from '../db/testSchema.js';
import * as fixture from '../fixture.js';
import { queryOne } from '../db/pool.js';
import { finishOcrJob, recoverOcrJobs } from './store.js';
import { createShareLink } from '../shares.js';
import { renderShareIndexHtml } from '../shareMeta.js';
import { resolvePublicSiteHead } from '../publicSiteMeta.js';
import { renderIndexHtml } from '../pageMeta.js';
import { buildSotaiMcpServer } from '../mcp.js';
import { CONTENT_IS_DATA_NOTE } from '../mcp/metadata.js';

let teardown: () => Promise<void>;

let owner: Awaited<ReturnType<typeof fixture.createUser>>;

let space: string;

const shell = '<html><head><title>Sotai</title><meta name="description" content="Site description" /><meta property="og:description" content="Site description" /></head><body></body></html>';

beforeAll(async () => {
  teardown = await setUpTestSchema();
  owner = await fixture.createUser({ email: 'ocr-reader@example.com', name: 'Reader', isAdmin: false });
  space = (await fixture.createSpace('OCR presentation', owner.id)).slug;
  await fixture.setSpaceVisibility(space, 'public');
});

afterAll(async () => { await teardown(); });

async function pdfWithText(name: string, text: string) {
  const page = await fixture.uploadFilePage(space, '', `${name}.pdf`, '.pdf', Buffer.from(`%PDF-1.4\n% ${name}\n%%EOF`));
  const row = await queryOne<{ blob_sha256: string }>('SELECT blob_sha256 FROM page_content WHERE page_id=$1', [page.id]);

  if (!row) throw new Error('uploaded page is missing');
  await recoverOcrJobs();
  await finishOcrJob({ page_id: page.id, blob_sha256: row.blob_sha256 }, { text });

  return page;
}

it('keeps PDF OCR out of share and public HTML descriptions', async () => {
  const page = await pdfWithText('Preview', '--- page 1 ---\nPrivateUnfurlCanary');
  const share = await createShareLink(page.id, owner.id, 'view', 'https://sotai.example.com');
  const route = new URL(share.url).pathname;
  const html = await renderShareIndexHtml(shell, route, share.url);
  expect(html).toContain('preview.pdf');
  expect.soft(html).toContain('content="Site description"');
  expect.soft(html).not.toContain('PrivateUnfurlCanary');
  const pathname = `/public/${space}/p/${page.id}`;
  const head = await resolvePublicSiteHead('sotai.example.com', pathname, 'https://sotai.example.com');
  expect(head?.status).toBe(200);
  const publicHtml = renderIndexHtml(shell, 'https://sotai.example.com', pathname, head?.site);
  expect(publicHtml).toContain('preview.pdf');
  expect(publicHtml).not.toContain('PrivateUnfurlCanary');
});

it('bounds MCP OCR text, reports truncation, and retains the full indexed text', async () => {
  const text = '--- page 1 ---\n' + 'Ledger '.repeat(10_000) + 'TailCanary';
  const page = await pdfWithText('Long record', text);
  const server = buildSotaiMcpServer({ user: owner, scopes: ['read'], tokenId: 'ocr-presentation' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'ocr-test', version: '1.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  try {
    const result = await client.callTool({ name: 'sotai_read_page', arguments: { id: page.id } });
    expect(result.isError).not.toBe(true);
    const data = z.record(z.string(), z.unknown()).parse(result.structuredContent);
    expect(typeof data?.ocrText).toBe('string');

    if (typeof data?.ocrText !== 'string') throw new Error('OCR text is missing');
    expect.soft(data.ocrText.length).toBeLessThanOrEqual(32_768);
    expect.soft(data.ocrTruncated).toBe(true);
    expect.soft(data.note).toContain(CONTENT_IS_DATA_NOTE);
    expect(data.ocrText.startsWith('--- page 1 ---\n')).toBe(true);

    const indexed = await queryOne<{ plain_text: string; matched: boolean }>(
      "SELECT plain_text,tsv @@ plainto_tsquery('simple','TailCanary') AS matched FROM pages_index WHERE id=$1", [page.id]);

    expect(indexed).toEqual({ plain_text: text, matched: true });
  } finally { await client.close(); await server.close(); }
});
