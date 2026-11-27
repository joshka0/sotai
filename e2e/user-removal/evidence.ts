import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const evidence: string[] = [];

export const note = (text: string) => evidence.push(text);

export class Prerequisite extends Error {}

export type Case = { id: string; name: string; run: () => Promise<void> };

export const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

export function save(folder: string, file: string, value: unknown) {
  fs.writeFileSync(path.join(folder, file), JSON.stringify(value, null, 2) + '\n');
  note(file);
}
