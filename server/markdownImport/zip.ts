/**
 * A bounded zip reader for Markdown import (layer 4). It reads the central
 * directory itself, so the original entry names reach the path checks
 * unchanged, and it inflates each entry with Node's zlib under a hard output
 * cap: the declared size. JSZip was not used: it normalizes names, and it
 * inflates whole entries with no output bound, so a lying size could exhaust
 * memory before any check ran (ADR 0019).
 */
import { crc32, inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';
import { ATTACHMENT_MAX_BYTES, MARKDOWN_IMPORT_LIMITS } from '../../shared/contracts.js';
import { invalidInput, type InputFile } from './manifest.js';

const inflate = promisify(inflateRaw) as (buffer: Buffer, options: { maxOutputLength: number }) => Promise<Buffer>;

interface CentralEntry {
  name: string;
  method: number;
  crc: number;
  compressed: number;
  size: number;
  offset: number;
}

const broken = (message = 'the archive is corrupt, encrypted, split or uses an unsupported format') => invalidInput('invalid_archive', message);

function u16(buf: Buffer, at: number): number {
  if (at + 2 > buf.length) throw broken();

  return buf.readUInt16LE(at);
}

function u32(buf: Buffer, at: number): number {
  if (at + 4 > buf.length) throw broken();

  return buf.readUInt32LE(at);
}

function utf8(bytes: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw broken('an entry name is not valid UTF-8');
  }
}

/** The central directory: names, sizes and methods. Refuses split, ZIP64, encrypted, symbolic-link and unsupported entries. */
function centralDirectory(archive: Buffer): { files: CentralEntry[]; directories: string[] } {
  const floor = Math.max(0, archive.length - 22 - 0xffff);
  let end = -1;

  for (let at = archive.length - 22; at >= floor; at--)
    if (archive.readUInt32LE(at) === 0x06054b50) {
      end = at;
      break;
    }

  if (end < 0) throw broken();
  const count = u16(archive, end + 10);

  if (u16(archive, end + 4) !== 0 || u16(archive, end + 6) !== 0 || u16(archive, end + 8) !== count) throw broken();

  if (count > MARKDOWN_IMPORT_LIMITS.entries) throw invalidInput('limit_exceeded', `the archive has more than ${MARKDOWN_IMPORT_LIMITS.entries} entries`);

  const size = u32(archive, end + 12),
    start = u32(archive, end + 16);

  if (count === 0xffff || start === 0xffffffff || start + size > end) throw broken();

  const files: CentralEntry[] = [],
    directories: string[] = [];

  let at = start;

  for (let i = 0; i < count; i++) {
    if (u32(archive, at) !== 0x02014b50) throw broken();

    const madeBy = u16(archive, at + 4) >> 8,
      flags = u16(archive, at + 8),
      method = u16(archive, at + 10);

    const crc = u32(archive, at + 16),
      compressed = u32(archive, at + 20),
      declared = u32(archive, at + 24);

    const nameLength = u16(archive, at + 28),
      extraLength = u16(archive, at + 30),
      commentLength = u16(archive, at + 32);

    const mode = u32(archive, at + 38) >>> 16,
      offset = u32(archive, at + 42);

    if (at + 46 + nameLength > archive.length) throw broken();
    const name = utf8(archive.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;

    if (flags & 0x1) throw broken('the archive is encrypted');

    if (madeBy === 3 && (mode & 0o170000) === 0o120000) throw broken('the archive contains a symbolic link');

    if (compressed === 0xffffffff || declared === 0xffffffff || offset === 0xffffffff) throw broken();

    if (name.endsWith('/')) {
      directories.push(name);
      continue;
    }

    if (method !== 0 && method !== 8) throw broken('the archive uses an unsupported compression method');
    files.push({ name, method, crc, compressed, size: declared, offset });
  }

  return { files, directories };
}

/**
 * Reads every file entry of `archive`. Declared sizes are checked against the
 * aggregate, ratio and per-file bounds before inflation; observed bytes, CRC-32 and the
 * declared size are checked during and after it.
 */
export async function readZip(archive: Buffer): Promise<{ files: InputFile[]; directories: string[] }> {
  const limits = MARKDOWN_IMPORT_LIMITS;
  const { files, directories } = centralDirectory(archive);
  const declared = files.reduce((sum, entry) => sum + entry.size, 0);
  const ceiling = Math.min(limits.inputBytes, limits.expansionRatio * archive.length);

  if (declared > ceiling)
    throw invalidInput('limit_exceeded', `the archive expands to more than ${limits.inputBytes} bytes or more than ${limits.expansionRatio} times its size`);

  // The per-file bound of folder input, before any entry is inflated; inflation never outgrows the declared size.
  if (files.some((entry) => entry.size > ATTACHMENT_MAX_BYTES))
    throw invalidInput('limit_exceeded', `an archive entry is larger than ${ATTACHMENT_MAX_BYTES} bytes`);
  const out: InputFile[] = [];
  let observed = 0;

  for (const entry of files) {
    if (u32(archive, entry.offset) !== 0x04034b50) throw broken();
    const data = entry.offset + 30 + u16(archive, entry.offset + 26) + u16(archive, entry.offset + 28);

    if (data + entry.compressed > archive.length) throw broken();
    const raw = archive.subarray(data, data + entry.compressed);
    let bytes: Buffer;

    if (entry.method === 0) bytes = Buffer.from(raw);
    else {
      try {
        bytes = await inflate(raw, { maxOutputLength: Math.max(1, entry.size) });
      } catch {
        throw broken('an archive entry is corrupt or larger than it declares');
      }
    }

    observed += bytes.length;

    if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) throw broken('an archive entry does not match its size or CRC-32');

    if (observed > ceiling) throw invalidInput('limit_exceeded', 'the archive expands beyond the import bounds');
    out.push({ path: entry.name, bytes });
  }

  return { files: out, directories };
}
