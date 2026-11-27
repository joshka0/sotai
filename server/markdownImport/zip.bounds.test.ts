/**
 * R04: a zip import refuses an entry larger than the 50 MiB attachment bound
 * before it inflates it, as folder input refuses such a part. The archive
 * stays within the 50 MiB transfer cap and the 100:1 expansion ratio.
 */
import { randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ATTACHMENT_MAX_BYTES } from '../../shared/contracts.js';
import { ImportInputError } from './manifest.js';
import { readZip } from './zip.js';

/** A one-entry zip of `size` bytes: 768 KiB of random bytes, then zeros, so it stays below 100:1. */
function zipOf(name: string, size: number): Buffer {
  const content = Buffer.alloc(size);
  randomBytes(768 * 1024).copy(content);
  const data = deflateRawSync(content, { level: 9 });
  const crc = 0x00000000; // never checked: the bound must refuse before inflation
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(size, 22); local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(size, 24); central.writeUInt16LE(nameBytes.length, 28);
  const centralStart = 30 + nameBytes.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + nameBytes.length, 12); end.writeUInt32LE(centralStart, 16);

  return Buffer.concat([local, nameBytes, data, central, nameBytes, end]);
}

describe('zip import entry bound (R04)', () => {
  it('refuses an entry above the attachment bound before inflating it', async () => {
    const archive = zipOf('large.bin', ATTACHMENT_MAX_BYTES + 1);
    expect(archive.length * 100).toBeGreaterThan(ATTACHMENT_MAX_BYTES + 1);
    expect(archive.length).toBeLessThan(ATTACHMENT_MAX_BYTES);
    const refused = await readZip(archive).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ImportInputError);
    expect(refused).toMatchObject({ reasonCode: 'limit_exceeded' });
  });
});
