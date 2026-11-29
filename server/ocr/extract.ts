import { writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { OCR_TIMEOUT_MS } from './limits.js';
import { runPdfTool } from './process.js';
import { createOcrScratch } from './scratch.js';
import { OcrFailure } from './errors.js';

export { OCR_TIMEOUT_MS } from './limits.js';

export function ocrMaxPages(): number {
  const pages = Number(process.env.OCR_MAX_PAGES || 50);

  if (!Number.isSafeInteger(pages) || pages < 1) throw new Error('OCR_MAX_PAGES must be a positive integer');

  return pages;
}

export async function extractPdfText(bytes: Buffer, signal: AbortSignal): Promise<string> {
  const dir = await createOcrScratch();
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(OCR_TIMEOUT_MS)]);
  const run = (command: Parameters<typeof runPdfTool>[0], args: string[]) => runPdfTool(command, args, deadline);

  try {
    const file = path.join(dir, 'source.pdf');
    await writeFile(file, bytes, { mode: 0o600 });
    const info = await run('pdfinfo', ['-enc', 'UTF-8', file]);
    // Metadata can contain Unicode line separators; only LF separates pdfinfo records.
    const lines = info.split('\n');
    const pageFields = lines.filter(line => line.startsWith('Pages:'));
    const encryptionFields = lines.filter(line => line.startsWith('Encrypted:'));
    const [pageField] = pageFields;
    const [encryptionField] = encryptionFields;

    if (pageFields.length !== 1 || encryptionFields.length !== 1 ||
        pageField === undefined || encryptionField === undefined ||
        lines.indexOf(encryptionField) !== lines.indexOf(pageField) + 1) {
      throw new OcrFailure('PDF page and encryption information is missing or ambiguous');
    }

    const encrypted = /^Encrypted:[ \t]+(yes|no)(?:[ \t]+\([^\r\n]*\))?[ \t]*$/.exec(encryptionField)?.[1];

    if (!encrypted) throw new OcrFailure('PDF encryption information is invalid');

    if (encrypted === 'yes') throw new OcrFailure('Encrypted PDFs are not supported');
    const count = Number(/^Pages:[ \t]+(\d+)[ \t]*$/.exec(pageField)?.[1]);

    if (!Number.isSafeInteger(count) || count < 1) throw new OcrFailure('PDF has no readable pages');
    const cap = ocrMaxPages();

    if (count > cap) throw new OcrFailure(`PDF has ${count} pages; OCR_MAX_PAGES is ${cap}`);
    const pages: string[] = [];

    for (let page = 1; page <= count; page++) {
      const image = path.join(dir, 'page');
      await run('pdftoppm', ['-f', String(page), '-l', String(page), '-singlefile', '-r', '250', '-scale-to', '3000', '-png', file, image]);
      const text = await run('tesseract', [image + '.png', 'stdout', '-l', 'eng', '--dpi', '250']);
      pages.push(`--- page ${page} ---\n${text.replaceAll('\0', '').trim()}`);
      await rm(image + '.png');
    }

    return pages.join('\n\n');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
