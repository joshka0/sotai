import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { expect, it, vi } from 'vitest';

vi.mock('../theme/index.js', () => ({ productName: () => 'Atlas "Wiki" $&' }));

import { listAssistantSkillNames, readAssistantSkill } from './skills.js';
import { loadAssistantSystemPrompt } from './context.js';
import { prepareAssistantWorkspace } from './workspace.js';

it('brands the shipped system prompt as literal Markdown text', async () => {
  const text = await loadAssistantSystemPrompt();
  expect(text).toContain('Atlas "Wiki" \\$&');
  expect(text).not.toMatch(/\bFolio\b/);
});

it('brands every shipped skill without changing its stable id or breaking YAML metadata', async () => {
  const names = await listAssistantSkillNames();
  expect(names).toEqual(['sotai-bases', 'sotai-boards', 'sotai-content', 'sotai-forms', 'sotai-mcp', 'sotai-tables']);

  for (const name of names) {
    const text = await readAssistantSkill(name); expect(text).not.toBeNull();
    const header = text!.match(/^---\n([\s\S]*?)\n---/); expect(header).not.toBeNull();
    expect(yaml.load(header![1])).toMatchObject({ name: expect.stringContaining('Atlas "Wiki" $&') });
    expect(text).not.toMatch(/\bFolio\b/);
  }
});

it('writes the same branded skills and context into the conversation workspace', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'theme-assistant-'));
  vi.stubEnv('CURSOR_AGENT_WORKSPACE_ROOT', root);

  try {
    const result = await prepareAssistantWorkspace({ user: { id: 'user', name: 'Reader', email: 'reader@example.com', isAdmin: false, createdAt: '2026-10-26' }, conversationId: 'conversation', runMode: 'ask', currentPath: null, space: null, pageId: null });
    expect(result.sotaiContext).toContain('Atlas "Wiki" \\$&');

    for (const name of await listAssistantSkillNames()) {
      const text = await fs.readFile(path.join(result.root, '.cursor', 'skills', name, 'SKILL.md'), 'utf8');
      expect(text).toBe(await readAssistantSkill(name));
      expect(text).toContain('Atlas');
    }
  } finally { vi.unstubAllEnvs(); await fs.rm(root, { recursive: true, force: true }); }
});
