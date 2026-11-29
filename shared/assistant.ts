import { z } from 'zod';
import type { AssistantFailureReason } from './assistantRuntime.js';
import type { AssistantRunInfo, AssistantStep } from './assistantRuns.js';
import type { AssistantFeedbackRating, AssistantSurveyDue } from './assistantAnalytics.js';

// ---------- AI assistant (Cursor SDK), 04.09.2026 — the orchestrator's contract ----------
// Sotai's built-in AI assistant: the Cursor key in the personal settings, the
// "Ask AI" chat at the bottom of the sidebar, the Ask/Agent modes.
// All /api/assistant/* routes are browser session (cookie) ONLY, a PAT does not go there.

export type AssistantRunMode = 'ask' | 'agent';


/** PUT /api/assistant/settings/key — checks the key with Cursor and saves it encrypted. */
export const saveAssistantKeyBodySchema = z.object({ apiKey: z.string().trim().min(1).max(5000) });

export type SaveAssistantKeyBody = z.infer<typeof saveAssistantKeyBodySchema>;

// ---------- Shared assistant keys (space / instance), 13.10.2026 — the orchestrator's contract ----------
// One Cursor key for everyone: an instance admin stores an instance-wide key
// (/api/admin/assistant/key), a space admin stores a key for one space
// (/api/spaces/:space/assistant-key). Stored encrypted like the personal key
// (FOLIO_SECRET), never sent to the browser — only the Cursor key name and who
// set it when. All routes cookie-only; PUT routes refuse in the public demo.
// Instance key: requireInstanceAdmin. Space key: canAdministerSpace (space admin
// or instance admin) — it is operational data in PostgreSQL, not git content.

export type SharedAssistantKeyScope = 'instance' | 'space';

/** GET /api/admin/assistant/key (instance) and GET /api/spaces/:space/assistant-key (space). */
export interface SharedAssistantKeyInfo {
  scope: SharedAssistantKeyScope;
  /** Space slug for `space`, null for `instance`. */
  space: string | null;
  configured: boolean;
  /** The key name Cursor returned during the check; null when not configured. */
  apiKeyName: string | null;
  /** Cursor account email returned by the check; may be null. */
  email: string | null;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
  /** Instance scope only (null for space): may members still use their own personal key? Default true. */
  personalKeysAllowed: boolean | null;
  /** FOLIO_SECRET is configured — the key can be saved encrypted. */
  encryptionAvailable: boolean;
  /** Node >= 22.13 — the Cursor SDK can be loaded. */
  runtimeAvailable: boolean;
}

/** PUT /api/admin/assistant/key and PUT /api/spaces/:space/assistant-key — checks the key with Cursor and saves it encrypted; DELETE removes it (204). */
export const saveSharedAssistantKeyBodySchema = saveAssistantKeyBodySchema;

/** PUT /api/admin/assistant/key-policy (instance admin). */
export const updateAssistantKeyPolicyBodySchema = z.object({ personalKeysAllowed: z.boolean() });

export type UpdateAssistantKeyPolicyBody = z.infer<typeof updateAssistantKeyPolicyBodySchema>;

/** POST /api/assistant/settings/check (body `{apiKey?}`; without it the saved key is checked). */
export interface AssistantConnectionCheck {
  ok: boolean;
  apiKeyName: string | null;
}

export interface AssistantModelOption {
  id: string;
  label: string;
  description: string | null;
}

/** GET /api/assistant/models — Cursor: `auto` first; Bedrock: only the configured model. */
export interface AssistantModelsResponse {
  items: AssistantModelOption[];
  /** The error text of the Cursor catalog when the list could not be obtained (then `auto` only). */
  error?: string | null;
}

/** PUT /api/assistant/settings/model */
export const updateAssistantModelBodySchema = z.object({ model: z.string().trim().min(1).max(100) });

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  /** The owner's 👍/👎 on an assistant message (GET /api/assistant/chat only); absent/null — not rated. */
  feedback?: AssistantFeedbackRating | null;
  /** The tool calls and reasoning of the run that wrote this answer (ADR 0027); absent when it had none. */
  steps?: AssistantStep[];
}

/** GET /api/assistant/chat?conversationId= (without an id — the user's latest conversation). */
export interface AssistantConversation {
  conversationId: string | null;
  title: string | null;
  model: string | null;
  messages: AssistantMessage[];
  /** Set when the "did it solve your question?" survey should be shown after `afterMessageId`. */
  surveyDue?: AssistantSurveyDue | null;
  /** The run in progress in this conversation (05.09.2026) — the UI subscribes to it instead of starting a new one. */
  activeRun?: AssistantRunInfo | null;
}

export interface AssistantConversationSummary {
  conversationId: string;
  title: string | null;
  model: string;
  createdAt: string;
  updatedAt: string;
  /** The id of the active run in this conversation, if any (05.09.2026). */
  activeRunId?: string | null;
}

/** GET /api/assistant/conversations — the latest 50, newest first. */
export interface AssistantConversationsResponse {
  items: AssistantConversationSummary[];
}

/**
 * POST /api/assistant/chat/stream — a JSON body, the response is
 * `application/x-ndjson`: one AssistantStreamEvent per line.
 * `space`/`pageId`/`currentPath` is the navigation context (where the user is
 * now); the agent gets it in the workspace.
 */
export const sendAssistantMessageBodySchema = z.object({
  message: z.string().trim().min(1).max(12_000),
  conversationId: z.string().uuid().nullable().optional(),
  startNew: z.boolean().optional(),
  runMode: z.enum(['ask', 'agent']).default('ask'),
  currentPath: z.string().trim().max(1000).nullable().optional(),
  space: z.string().trim().max(200).nullable().optional(),
  pageId: z.string().trim().max(100).nullable().optional(),
}).strict();

export type SendAssistantMessageBody = z.infer<typeof sendAssistantMessageBodySchema>;

export type AssistantStreamEvent =
  | { type: 'conversation'; conversationId: string }
  | { type: 'status'; status: 'starting' | 'thinking' | 'tool' | 'writing'; label?: string }
  | { type: 'delta'; text: string }
  /** Adds a step, or replaces the step with the same id. */
  | { type: 'step'; step: AssistantStep }
  | { type: 'complete'; conversationId: string; message: AssistantMessage }
  | { type: 'stopped'; conversationId: string }
  | { type: 'error'; code: 'ASSISTANT_KEY_REQUIRED' | 'ASSISTANT_RUNTIME_UNAVAILABLE' | 'ASSISTANT_BUSY' | 'ASSISTANT_PROVIDER_FAILED' | 'VALIDATION'; reason?: AssistantFailureReason };

/** POST /api/assistant/chat/:conversationId/stop → 202 `{stopped: true}`. */

// ---------- AI assistant: continuous runs (shared/assistantRuns.ts) ----------
export type { ActiveAssistantRunResponse, AssistantRunEvent, AssistantRunInfo, AssistantRunStatus, AssistantRunStep, AssistantStep, StartAssistantRunResponse } from './assistantRuns.js';

/** POST /api/assistant/runs/:runId/stop → 202 `{ stopped: true }` — the only way to cancel a run. */



/**
 * "Ask Sotai AI" on a public site (13.10.2026) — anonymous visitors ask questions
 * about THIS space only. Registered outside the session scope; every route 404s
 * `space not found` unless the space is public AND `allowAssistant` is on, and
 * is refused (403) in the public demo. Runs are Ask-only and act as the built-in
 * "Public visitor" system user, confined to the public page set of this one space
 * (no restricted page, no `.agent/**` content, no `_templates/`, no other space,
 * no page history). Key: the space's shared key → the instance key → CURSOR_API_KEY
 * (a personal key never applies) — 409 `Sotai AI is not configured for this site`
 * when there is none.
 *
 *   POST /api/public/spaces/:slug/assistant/runs                       body PublicAssistantRunBody → 202 PublicAssistantRunStarted
 *        Limits per process, sliding hour, checked before any work → 429 + Retry-After:
 *        PUBLIC_ASSISTANT_RUNS_PER_HOUR per IP (default 20), PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR per space (default 200).
 *        Without `conversationId` a new conversation and a new `guestToken` are created; with it, `guestToken`
 *        must be the one that conversation was created with (404 otherwise). A `pageId` outside the public set is ignored.
 *   GET  /api/public/spaces/:slug/assistant/runs/:runId/events?since=&guestToken=   → NDJSON AssistantRunEvent (same stream as the signed-in route)
 *   POST /api/public/spaces/:slug/assistant/runs/:runId/stop            body { guestToken } → 202 { stopped: true }
 *   GET  /api/public/spaces/:slug/assistant/conversations/:id?guestToken=           → PublicAssistantConversation
 * A wrong/missing guest token, a run or conversation of another space, and an unknown id are all the same 404.
 * The guest token is a bearer secret of that one conversation: keep it client-side (e.g. sessionStorage), never in a URL the visitor shares.
 */

/** 202 of POST /api/public/spaces/:slug/assistant/runs. `guestToken` is the conversation's token (new or the one sent). */
export interface PublicAssistantRunStarted {
  runId: string;
  conversationId: string;
  guestToken: string;
}

/** POST /api/public/spaces/:slug/assistant/runs/:runId/stop. */
export const publicAssistantStopBodySchema = z.object({ guestToken: z.string().max(128) });

/** GET /api/public/spaces/:slug/assistant/conversations/:id?guestToken= — the chat to restore after a reload. */
export interface PublicAssistantConversation {
  messages: Array<Pick<AssistantMessage, 'id' | 'role' | 'content' | 'createdAt' | 'steps'>>;
  /** The run still in progress in this conversation (subscribe to its events), or null. */
  activeRunId: string | null;
}
