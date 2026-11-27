import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';

export const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export type Fixture = { bytes: Buffer; words: string[]; numbers: string[]; pages: number; name: string };

// The PDF writer is fixture glue. Image pages have only Do operators, never text operators.
function pdf(pages: { image?: Buffer; text?: string }[]) {
  const objects: Buffer[] = [];

  const add = (value: string | Buffer) => {
    objects.push(Buffer.isBuffer(value) ? value : Buffer.from(value));

    return objects.length;
  };

  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids: number[] = [];

  for (const page of pages) {
    let imageId: number | undefined;

    if (page.image)
      imageId = add(
        Buffer.concat([
          Buffer.from(
            `<< /Type /XObject /Subtype /Image /Width 2125 /Height 2750 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.image.length} >>\nstream\n`,
          ),
          page.image,
          Buffer.from('\nendstream'),
        ]),
      );
    const operators = page.image ? 'q 612 0 0 792 0 0 cm /Scan Do Q' : `BT /F1 24 Tf 60 700 Td (${page.text}) Tj ET`;
    const stream = add(`<< /Length ${Buffer.byteLength(operators)} >>\nstream\n${operators}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> ${imageId ? `/XObject << /Scan ${imageId} 0 R >>` : ''} >> /Contents ${stream} 0 R >>`,
      ),
    );
  }

  objects[1] = Buffer.from(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((id) => `${id} 0 R`).join(' ')}] >>`);
  const chunks = [Buffer.from('%PDF-1.4\n')];
  const offsets = [0];
  let offset = chunks[0].length;
  objects.forEach((object, i) => {
    offsets.push(offset);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), object, Buffer.from('\nendobj\n')]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  chunks.push(
    Buffer.from(
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
        .slice(1)
        .map((n) => `${String(n).padStart(10, '0')} 00000 n \n`)
        .join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`,
    ),
  );

  return Buffer.concat(chunks);
}

export async function generate(folder: string, cap: number) {
  const catalog: Record<string, Fixture> = {};

  const truth = [
    { word: 'quartz', number: '731942' },
    { word: 'saffron', number: '862153' },
    { word: 'cobalt', number: '953264' },
    { word: 'juniper', number: '624375' },
    { word: 'harbor', number: '415286' },
    { word: 'velvet', number: '586397' },
    { word: 'marigold', number: '697418' },
    { word: 'granite', number: '178529' },
  ];

  const images: Buffer[] = [];

  for (let i = 0; i < truth.length; i++) {
    const { word, number } = truth[i];
    const target = path.join(folder, `scan-${i + 1}.jpg`);
    execFileSync(
      'magick',
      [
        '-size',
        '2125x2750',
        'xc:white',
        '-font',
        '/System/Library/Fonts/Supplemental/Arial.ttf',
        '-pointsize',
        '60',
        '-fill',
        'black',
        '-gravity',
        'NorthWest',
        '-annotate',
        '+180+250',
        `Archive ${word}\nItem        Quantity\nLedger      ${number}\nVerified record page ${i + 1}`,
        '-colorspace',
        'sRGB',
        '-type',
        'TrueColor',
        target,
      ],
      { timeout: 30_000 },
    );

    const recognized = execFileSync('tesseract', [target, 'stdout', '-l', 'eng', '--psm', '6'], {
      encoding: 'utf8',
      timeout: 30_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, OMP_THREAD_LIMIT: '1' },
    });

    assert.ok(recognized.toLowerCase().includes(word) && recognized.includes(number), `fixture OCR calibration failed for page ${i + 1}`);
    fs.writeFileSync(path.join(folder, `calibration-${i + 1}.txt`), recognized);
    images.push(fs.readFileSync(target));
  }

  const scan = (name: string, indices: number[]) => {
    catalog[name] = {
      name: `${name}.pdf`,
      bytes: pdf(indices.map((i) => ({ image: images[i] }))),
      pages: indices.length,
      words: indices.map((i) => truth[i].word),
      numbers: indices.map((i) => truth[i].number),
    };
  };

  scan('single', [0]);
  scan('replacement', [1]);
  scan('multi', [0, 1, 2]);
  scan(
    'large',
    Array.from({ length: cap }, (_, i) => i % truth.length),
  );
  scan(
    'over-cap',
    Array.from({ length: cap + 1 }, (_, i) => i % truth.length),
  );
  catalog.text = { name: 'text.pdf', bytes: pdf([{ text: 'Orchard ledger 384761' }]), words: ['orchard'], numbers: ['384761'], pages: 1 };
  catalog.corrupt = { name: 'corrupt.pdf', bytes: Buffer.from('%PDF-1.4\nbroken cross reference\n'), words: [], numbers: [], pages: 0 };
  const input = path.join(folder, 'single.pdf');
  fs.writeFileSync(input, catalog.single.bytes);
  // PDFKit produces a real encrypted PDF, including an encrypted content stream.
  execFileSync('swift', [path.join(import.meta.dirname, 'encrypt.swift'), input, path.join(folder, 'encrypted.pdf')], {
    timeout: 120_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  catalog.encrypted = { ...catalog.single, name: 'encrypted.pdf', bytes: fs.readFileSync(path.join(folder, 'encrypted.pdf')) };
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Office memorandum</w:t></w:r></w:p></w:body></w:document>',
  );
  catalog.office = { name: 'replacement.docx', bytes: await zip.generateAsync({ type: 'nodebuffer' }), words: [], numbers: [], pages: 0 };
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const manifest = [];

  for (const [name, fixture] of Object.entries(catalog)) {
    fs.writeFileSync(path.join(folder, fixture.name), fixture.bytes);
    let extracted = '';

    if (!['corrupt', 'office'].includes(name)) {
      if (name === 'encrypted') {
        await assert.rejects(getDocument({ data: new Uint8Array(fixture.bytes) }).promise, /password/i);
      }

      const task = getDocument({ data: new Uint8Array(fixture.bytes), password: name === 'encrypted' ? 'fixture-only' : undefined, useSystemFonts: true });
      const document = await task.promise;
      assert.equal(document.numPages, fixture.pages);

      for (let n = 1; n <= document.numPages; n++) {
        const content = await (await document.getPage(n)).getTextContent();
        extracted += content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
      }

      if (name === 'text') assert.match(extracted, /Orchard ledger 384761/);
      else assert.equal(extracted.trim(), '', `${name} must have no text layer`);
      await task.destroy();
    } else if (name === 'corrupt') await assert.rejects(getDocument({ data: new Uint8Array(fixture.bytes) }).promise);
    manifest.push({
      name,
      filename: fixture.name,
      sha256: sha(fixture.bytes),
      size: fixture.bytes.length,
      pages: fixture.pages,
      words: fixture.words,
      numbers: fixture.numbers,
      extracted,
    });
  }

  fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  return catalog;
}
