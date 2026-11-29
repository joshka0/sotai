import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderAssistantText } from './brandText.js';

/** The skills the server ships: server/assistant/skills/<name>/SKILL.md. */
export const SKILLS_DIR = path.join(process.cwd(), 'server', 'assistant', 'skills');

/** Names of the shipped skills, sorted; [] when the directory is missing. */
export async function listAssistantSkillNames(): Promise<string[]> {
  try {
    const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
    const names: string[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      if (await readFile(path.join(SKILLS_DIR, entry.name, 'SKILL.md'), 'utf8').then(() => true, () => false)) names.push(entry.name);
    }

    return names.sort();
  } catch {
    return [];
  }
}

/** The text of one shipped skill, or null for a name that is not one of listAssistantSkillNames() (never a path: the name is matched against the directory listing, not joined blindly). */
export async function readAssistantSkill(name: string): Promise<string | null> {
  if (!(await listAssistantSkillNames()).includes(name)) return null;

  return readFile(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8').then(renderAssistantText).catch(() => null);
}
