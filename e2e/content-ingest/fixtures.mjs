import { deflateRawSync } from 'node:zlib';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

export const file = (path, text) => ({ path, bytes: Buffer.isBuffer(text) ? text : Buffer.from(text) });

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n');

export const tree = () => [
  file('start.md', '---\ntitle: Foreign title\nid: imported-id\nforeign-key: keep-me\n---\n# Start\n\n[Setup](guides/setup.md#details)\n![Dot](media/dot.png)\n[PDF](media/sample.pdf)\n'),
  file('guides/setup.md', '# Setup\n\n## Details\nBack to [Start](../start.md).\n'),
  file('media/dot.png', PNG), file('media/sample.pdf', PDF),
];

function crc32(bytes) {
  let crc = 0xffffffff;

  for (const value of bytes) {
    crc ^= value;

    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

// Original entry names must survive fixture construction, including unsafe names.
export function zip(files, { deflate = false, flags = 0, method, mode = 0o100644, declaredSize } = {}) {
  const locals = []; const centrals = []; let offset = 0;

  for (const f of files) {
    const name = Buffer.from(f.path); const compressed = deflate ? deflateRawSync(f.bytes) : f.bytes;
    const compression = method ?? (deflate ? 8 : 0); const crc = crc32(f.bytes);
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4); header.writeUInt16LE(flags | 0x800, 6); header.writeUInt16LE(compression, 8);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(declaredSize ?? f.bytes.length, 22); header.writeUInt16LE(name.length, 26);
    const local = Buffer.concat([header, name, compressed]); locals.push(local);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(0x0314, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(flags | 0x800, 8);
    central.writeUInt16LE(compression, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(declaredSize ?? f.bytes.length, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE((mode << 16) >>> 0, 38); central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name])); offset += local.length;
  }

  const directory = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, directory, end]);
}

export async function validateFixtures() {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);

  for (const deflate of [false, true]) {
    const expected = tree(); const archive = zip(expected, { deflate });
    const parsed = await JSZip.loadAsync(archive, { checkCRC32: true });
    assert.deepEqual(Object.keys(parsed.files).sort(), expected.map(f => f.path).sort());

    for (const f of expected) assert.deepEqual(await parsed.file(f.path).async('nodebuffer'), f.bytes);
  }

  const unsafe = zip([file('../escape.md', '# Escape')]);
  assert.ok(unsafe.includes(Buffer.from('../escape.md')));

  return { crc32: 'cbf43926', storedAndDeflatedRoundtrip: true, unsafeOriginalPreserved: true };
}
