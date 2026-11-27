import { assistantBrandName, renderAssistantText } from './brandText.js';
/**
 * AI assistant, Cursor runtime only — per-conversation filesystem workspace
 * and SDK state directory. The prompt context itself comes from context.ts,
 * which every runtime shares. Ported
 * from a sibling project's server/assistant/workspace.ts, simplified per this
 * round's instructions: no uploads/outputs/personalization/system-access (no
 * Sotai equivalent of that project's file attachments or per-system read/write
 * toggles — the assistant's only external surface is the in-process MCP
 * tools from tools.ts). No secrets (API key, cookies) are ever written into
 * this directory — the Cursor SDK gets the key in memory only
 * (cursorRuntime.ts).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildAssistantContext, type AssistantContext, type AssistantContextRequest } from './context.js';
import { SKILLS_DIR } from './skills.js';

const DATA_DIR = path.join(process.cwd(), 'data');

function shortHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export function resolveAssistantWorkspaceRoot(): string {
  return process.env.CURSOR_AGENT_WORKSPACE_ROOT || path.join(DATA_DIR, 'assistant', 'workspaces');
}

export function resolveAssistantStateDir(): string {
  return process.env.CURSOR_AGENT_STATE_DIR || path.join(DATA_DIR, 'assistant', 'state');
}

export function resolveConversationWorkspace(userId: string, conversationId: string): string {
  return path.join(resolveAssistantWorkspaceRoot(), shortHash(userId), shortHash(conversationId));
}

/** Copies every server/assistant/skills/<name>/SKILL.md into <root>/.cursor/skills/<name>/SKILL.md. A skill directory the SKILLS round hasn't populated yet (no SKILL.md there) is skipped, not an error — this module must not fail just because a sibling round is still in flight. */
async function syncAssistantSkills(root: string): Promise<void> {
  const destination = path.join(root, '.cursor', 'skills');
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  let names: string[] = [];

  try {
    names = (await readdir(SKILLS_DIR, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return; // server/assistant/skills/ doesn't exist yet
  }

  for (const name of names) {
    const src = path.join(SKILLS_DIR, name, 'SKILL.md');

    try {
      const destDir = path.join(destination, name);
      await mkdir(destDir, { recursive: true });
      await writeFile(path.join(destDir, 'SKILL.md'), renderAssistantText(await readFile(src, 'utf8')), 'utf8');
    } catch {
      // SKILL.md not written yet for this skill — skip it, don't fail the workspace.
    }
  }
}

function workspaceMarkdown(context: AssistantWorkspaceContext): string {
  return [
    `# ${assistantBrandName()} AI workspace`,
    '',
    'This directory is isolated for one conversation.',
    '',
    '## Layout',
    '',
    `- \`.sotai/context/sotai-context.md\` — a reference on ${assistantBrandName()} data and API.`,
    '- `.sotai/runtime/current-context.md` — the current mode, space and page of the user.',
    '- `.cursor/skills/` — working instructions for the available tools.',
    '- `scratch/` — temporary drafts.',
    '',
    `Conversation id: \`${context.conversationId}\``,
    '',
  ].join('\n');
}

export interface AssistantWorkspaceContext extends AssistantContextRequest {
  conversationId: string;
}

export interface PreparedAssistantWorkspace extends AssistantContext {
  root: string;
}

/**
 * Creates the minimal per-conversation workspace directory that the Cursor
 * SDK needs, and returns the turn's authorized context (context.ts). No API
 * key, cookie or other secret is ever written here — those reach the Cursor
 * SDK in memory only (see cursorRuntime.ts).
 *
 * The workspace is keyed by (user, conversation) only — a conversation is not
 * bound to a space, the panel carries it across spaces as the user navigates.
 * Every file below that depends on the space (agent-rules.md,
 * current-context.md) is rewritten on every call, so nothing from a space the
 * user used to read survives into a run that no longer may.
 */
export async function prepareAssistantWorkspace(requested: AssistantWorkspaceContext): Promise<PreparedAssistantWorkspace> {
  const { request, context } = await buildAssistantContext(requested);
  const root = resolveConversationWorkspace(request.user.id, request.conversationId);
  const contextDir = path.join(root, '.sotai', 'context');
  const runtimeDir = path.join(root, '.sotai', 'runtime');
  await Promise.all([
    mkdir(contextDir, { recursive: true }),
    mkdir(runtimeDir, { recursive: true }),
    mkdir(path.join(root, 'scratch'), { recursive: true }),
  ]);
  await syncAssistantSkills(root);

  await Promise.all([
    writeFile(path.join(root, '.sotai', 'WORKSPACE.md'), workspaceMarkdown(request), 'utf8'),
    writeFile(path.join(contextDir, 'sotai-context.md'), `${context.sotaiContext}\n`, 'utf8'),
    writeFile(path.join(runtimeDir, 'current-context.md'), context.runtimeContext, 'utf8'),
    // Written even when empty — an admin who just added the space's first
    // .agent page shouldn't need to guess why a stale file lingers.
    writeFile(path.join(contextDir, 'agent-rules.md'), `${context.agentRules}\n`, 'utf8'),
  ]);

  return { root, ...context };
}
