import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractPdfText } from './extract.js';

const OCR_CASE_TIMEOUT_MS = 20_000;

// Real PDF metadata reaches Poppler and Tesseract; no tool output is mocked.
function twoPagePdf(title: string): Buffer {
  const titleHex = Buffer.from('\ufeff' + title, 'utf16le').swap16().toString('hex');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
    `<< /Title <${titleHex}> >>`,
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(body));
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body);
  body += 'xref\n0 6\n0000000000 65535 f \n';
  body += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size 6 /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(body);
}

const markers = (text: string) => text.match(/^--- page \d+ ---$/gm);

const extract = (title: string) => extractPdfText(twoPagePdf(title), new AbortController().signal);

afterEach(() => vi.unstubAllEnvs());

describe.each([
  { label: 'Unicode line separator', separator: '\u2028' },
  { label: 'Unicode paragraph separator', separator: '\u2029' },
])('PDF metadata with $label', ({ separator }) => {
  it('cannot hide a page with a forged Pages field', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '2');
    const text = await extract(`Example${separator}Pages: 1`);
    expect(markers(text)).toEqual(['--- page 1 ---', '--- page 2 ---']);
  }, OCR_CASE_TIMEOUT_MS);

  it('cannot bypass the document page cap with a forged Pages field', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '1');
    await expect(extract(`Example${separator}Pages: 1`)).rejects.toThrow('OCR_MAX_PAGES is 1');
  }, OCR_CASE_TIMEOUT_MS);

  it('cannot mark an unencrypted PDF as encrypted', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '2');
    const text = await extract(`Example${separator}Encrypted: yes`);
    expect(markers(text)).toEqual(['--- page 1 ---', '--- page 2 ---']);
  }, OCR_CASE_TIMEOUT_MS);
});

async function fullPagesOrAmbiguousInfo(title: string): Promise<void> {
  const text = await extract(title).catch((error: unknown) => {
    if (!(error instanceof Error)) throw error;
    expect(error.message).toBe('PDF page and encryption information is missing or ambiguous');

    return undefined;
  });

  if (text !== undefined) expect(markers(text)).toEqual(['--- page 1 ---', '--- page 2 ---']);
}

describe.each([
  { label: 'LF', separator: '\n' },
  { label: 'CR', separator: '\r' },
])('PDF metadata with $label', ({ separator }) => {
  it('returns both pages or rejects ambiguous page information', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '2');
    await fullPagesOrAmbiguousInfo(`Example${separator}Pages: 1`);
  }, OCR_CASE_TIMEOUT_MS);

  it('cannot bypass the page cap', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '1');
    await expect(extract(`Example${separator}Pages: 1`)).rejects.toThrow(
      /PDF has 2 pages; OCR_MAX_PAGES is 1|PDF page and encryption information is missing or ambiguous/,
    );
  }, OCR_CASE_TIMEOUT_MS);

  it('returns both pages or rejects ambiguous encryption information', async () => {
    vi.stubEnv('OCR_MAX_PAGES', '2');
    await fullPagesOrAmbiguousInfo(`Example${separator}Encrypted: yes`);
  }, OCR_CASE_TIMEOUT_MS);
});
