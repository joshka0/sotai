import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const processToken = randomUUID();

export const createOcrScratch = () => mkdtemp(path.join(tmpdir(), `sotai-ocr-${process.pid}-${processToken}-`));

function isAbsent(pid: number): boolean {
  try {
    process.kill(pid, 0);

    return false;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ESRCH';
  }
}

export async function sweepOcrScratch(): Promise<void> {
  for (const entry of await readdir(tmpdir(), { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('sotai-ocr-')) continue;
    const directory = path.join(tmpdir(), entry.name);
    const owner = /^sotai-ocr-(\d+)-(?:([0-9a-f-]{36})-)?/.exec(entry.name);

    if (!owner || owner[2] === processToken) continue;
    const pid = Number(owner[1]);
    // A reused PID can identify this process but a previous instance's files.
    // Other live owners and unknown names may still be using their files.
    const previousInstance = pid === process.pid && owner[2] !== undefined;

    if (previousInstance || isAbsent(pid)) await rm(directory, { recursive: true, force: true });
  }
}
