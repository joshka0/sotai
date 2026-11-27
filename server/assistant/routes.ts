/**
 * AI assistant — /api/assistant/* run and conversation routes, cookie-session only
 * (session.requireCookieAuth first in every handler — a PAT must never reach
 * this: see shared/contracts.ts's own comment on the AI-assistant section).
 * Registered inside index.ts's protectedScope, next to registerPageChangeRoutes.
 *
 * 05.09.2026 — a run is now a server-side task (runs.ts's RunManager), not
 * something that lives and dies inside one HTTP request: POST /runs starts
 * it and returns immediately, GET /runs/:runId/events is a pure subscriber
 * (a dropped connection here does NOT cancel the run — see runs.ts's doc
 * comment). POST /chat/stream is kept as a thin backward-compatible wrapper
 * around the same startRun()/subscribe() pair.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  ActiveAssistantRunResponse,
  AssistantFeedbackResponse,
  AssistantConversation,
  AssistantConversationsResponse,
  AssistantMessage,
  AssistantRunEvent,
  AssistantStreamEvent,
  SendAssistantMessageBody,
  StartAssistantRunResponse,
} from '../../shared/contracts.js';
import { assistantFeedbackBodySchema, assistantSurveyBodySchema, sendAssistantMessageBodySchema } from '../../shared/contracts.js';
import * as session from '../auth/session.js';
import { assertNotDemo } from '../demo.js';
import { badRequest, notFound } from '../errors.js';
import { parseBody, queryString } from '../validate.js';
import * as assistantStore from './store.js';
import type { AssistantConversationRow } from './store.js';
import { serializeMessage } from './runStore.js';
import * as runs from './runs.js';
import * as analytics from './analytics.js';
import { authorizeAssistantNavigation } from './access.js';
import { admitRuntime, newConversationRuntime } from './admission.js';
import type { RuntimeSelection } from './runtime.js';
import { requireRuntimeOn } from './runtimePolicy.js';
import { registerAssistantSettingsRoutes } from './settingsRoutes.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ndjsonHeaders = {
  'content-type': 'application/x-ndjson; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  'x-accel-buffering': 'no',
} as const;



/**
 * Shared by POST /runs, POST /chat/stream: finds/creates the conversation a
 * message belongs to (explicit id > startNew > latest). A conversation stays
 * with its runtime: a message under another runtime starts a new conversation,
 * and the old one stays readable as it is.
 */
async function resolveConversationForMessage(userId: string, input: SendAssistantMessageBody, selection: RuntimeSelection): Promise<AssistantConversationRow> {
  let conversation = input.startNew
    ? null
    : input.conversationId
      ? await assistantStore.findConversation(input.conversationId, userId)
      : await assistantStore.findLatestConversation(userId);

  if (input.conversationId && !conversation) throw notFound('assistant conversation');

  if (conversation?.runtime !== selection.runtime) conversation = null;

  if (!conversation) {
    const title = input.message.slice(0, 80);
    conversation = await assistantStore.insertConversation({ userId, title, ...(await newConversationRuntime(selection, userId)) });
  }

  return conversation;
}

/**
 * The ONE start-a-run path behind POST /runs and the compatibility POST
 * /chat/stream (they used to repeat this block, which is how a check could
 * land in one and not the other). The `space` and `pageId` in the body are
 * client claims about where the user is, and the assistant loads data keyed by
 * them (the space's `.agent` rules, the open page) — so they are authorized
 * first, before any conversation is found or created and before the key is
 * resolved: a space the caller cannot read is a 404 `space not found`, the same
 * answer as for a slug that does not exist (security review F-05). A
 * `conversationId` does not bypass it: the conversation is the caller's own
 * but is not bound to a space, so every message is checked on its own.
 *
 * Off refuses (409) before anything else is read. The runtime is selected
 * once, here, and the run keeps that selection (admission.ts).
 */
async function startRunForRequest(request: FastifyRequest): Promise<{ runId: string; conversationId: string }> {
  const user = request.authUser!;
  const input = parseBody(sendAssistantMessageBodySchema, request.body);
  await requireRuntimeOn();
  const navigation = await authorizeAssistantNavigation(user, input);
  const selection = await admitRuntime(user, navigation.space, false);
  const conversation = await resolveConversationForMessage(user.id, input, selection);

  return runs.startRun({
    user,
    conversation,
    message: input.message,
    runMode: input.runMode,
    currentPath: input.currentPath ?? null,
    space: navigation.space,
    pageId: navigation.pageId,
    selection,
  });
}

/**
 * GET .../runs/:runId/events — the NDJSON subscription to a run, shared by the
 * signed-in route and the public-site route (publicRoutes.ts), which differ
 * only in WHO may read a run: `mayRead` gets the run's owner and conversation
 * and is asked BEFORE anything is written; false (or an unknown run) is a 404
 * `assistant run not found`, never a hijacked half-open stream.
 *
 * Live run: replay of the buffer with seq > since, then live events until the
 * terminal one. A run no longer in memory (evicted after RETAIN_MS, or lost
 * across a restart): its terminal state from ai_runs, once.
 */
export async function streamRunEvents(
  request: FastifyRequest,
  reply: FastifyReply,
  runId: string,
  since: number,
  mayRead: (run: { userId: string; conversationId: string }) => boolean | Promise<boolean>,
): Promise<void> {
  const peeked = runs.peek(runId);

  if (peeked) {
    if (!(await mayRead(peeked))) throw notFound('assistant run');
    reply.hijack();
    reply.raw.writeHead(200, ndjsonHeaders);
    let closed = false;
    // Declared before `send` and reassigned right after — runs.subscribe()
    // below calls `send` SYNCHRONOUSLY while replaying buffered events, and
    // if the replay's last event is already terminal, `send` needs to call
    // `unsubscribe()` from inside that very call. A `const unsubscribe =
    // runs.subscribe(...)` one-liner puts `unsubscribe` in the temporal
    // dead zone for exactly that synchronous replay call — `send` throwing
    // a ReferenceError there left the hijacked response hanging forever
    // (caught live in this round's own smoke test: a replay-only
    // reconnect stalled for the full curl --max-time instead of closing).
    let unsubscribe: (() => void) | null = null;

    const send = (event: AssistantRunEvent): void => {
      if (closed || reply.raw.writableEnded || reply.raw.destroyed) return;
      reply.raw.write(`${JSON.stringify(event)}\n`);

      if (event.type === 'complete' || event.type === 'stopped' || event.type === 'error') {
        closed = true;
        unsubscribe?.();
        reply.raw.end();
      }
    };

    const subscribed = runs.subscribe(runId, since, send);

    if (!subscribed) {
      // Evicted between peek() and here (mayRead may have awaited): answer from the database instead of hanging open.
      const historical = await runs.loadTerminalFromDb(runId);

      if (historical && historical.event.type !== 'ping' && historical.event.seq > since) send(historical.event);

      if (!closed && !reply.raw.writableEnded) reply.raw.end();

      return;
    }

    unsubscribe = subscribed;
    // Only unsubscribe on a dropped connection — never abort the run itself.
    request.raw.on('close', () => {
      if (!closed) {
        closed = true;
        unsubscribe?.();
      }
    });

    return;
  }

  // Not in memory: either it finished long enough ago to be evicted, or it
  // was lost across a restart (runs.recoverAfterRestart turned it into
  // 'error') — either way ai_runs still has its terminal state.
  const historical = await runs.loadTerminalFromDb(runId);

  if (!historical || !(await mayRead(historical))) throw notFound('assistant run');
  reply.hijack();
  reply.raw.writeHead(200, ndjsonHeaders);

  if (historical.event.type !== 'ping' && historical.event.seq > since) {
    reply.raw.write(`${JSON.stringify(historical.event)}\n`);
  }

  reply.raw.end();
}

export function registerAssistantRoutes(app: FastifyInstance): void {
  registerAssistantSettingsRoutes(app);

  app.get('/api/assistant/chat', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    const conversationId = queryString(request.query, 'conversationId') || undefined;

    const conversation = conversationId
      ? await assistantStore.findConversation(conversationId, user.id)
      : await assistantStore.findLatestConversation(user.id);

    if (conversationId && !conversation) throw notFound('assistant conversation');
    const messages = conversation ? await assistantStore.listMessages(conversation.id) : [];

    const ratings = await analytics.listFeedback(
      messages.filter((m) => m.role === 'assistant').map((m) => m.id),
      user.id,
    );

    const surveyDue = conversation ? await analytics.computeSurveyDue(conversation.id) : null;

    return {
      conversationId: conversation?.id ?? null,
      title: conversation?.title ?? null,
      model: conversation?.model ?? null,
      messages: messages.map((m) => (m.role === 'assistant' ? { ...serializeMessage(m), feedback: ratings.get(m.id) ?? null } : serializeMessage(m))),
      surveyDue,
      activeRun: conversation ? runs.getActiveRunForConversation(conversation.id) : null,
    } satisfies AssistantConversation;
  });

  app.put('/api/assistant/messages/:messageId/feedback', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    const { messageId } = request.params as { messageId: string };
    const body = parseBody(assistantFeedbackBodySchema, request.body);

    // A malformed id can never match a message; answering 404 avoids a uuid cast error.
    if (!UUID_RE.test(messageId) || !(await analytics.findOwnedAssistantMessage(messageId, user.id))) throw notFound('assistant message');
    await analytics.setFeedback(messageId, user.id, body.rating);

    return { messageId, rating: body.rating } satisfies AssistantFeedbackResponse;
  });

  app.post('/api/assistant/conversations/:conversationId/survey', async (request, reply) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    const { conversationId } = request.params as { conversationId: string };
    const body = parseBody(assistantSurveyBodySchema, request.body);
    const conversation = UUID_RE.test(conversationId) ? await assistantStore.findConversation(conversationId, user.id) : null;

    if (!conversation) throw notFound('assistant conversation');

    if (!(await analytics.isAssistantMessageOf(body.afterMessageId, conversation.id))) {
      throw badRequest('afterMessageId must be an assistant message of this conversation');
    }

    await analytics.upsertSurvey({
      conversationId: conversation.id,
      userId: user.id,
      afterMessageId: body.afterMessageId,
      answer: body.answer,
      comment: body.comment?.trim() || null,
    });
    reply.status(201);

    return { ok: true };
  });

  app.get('/api/assistant/conversations', async (request) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;

    const items = (await assistantStore.listConversations(user.id)).map((conversation) => ({
      conversationId: conversation.id,
      title: conversation.title,
      model: conversation.model,
      createdAt: conversation.createdAt.toISOString(),
      updatedAt: conversation.updatedAt.toISOString(),
      activeRunId: runs.getActiveRunForConversation(conversation.id)?.runId ?? null,
    }));

    return { items } satisfies AssistantConversationsResponse;
  });

  // --- Continuous runs (05.09.2026) ----------------------------------------

  app.post('/api/assistant/runs', async (request, reply) => {
    assertNotDemo('The AI assistant');
    session.requireCookieAuth(request);
    const { runId, conversationId } = await startRunForRequest(request);
    reply.status(202);

    return { conversationId, runId } satisfies StartAssistantRunResponse;
  });

  app.get('/api/assistant/runs/:runId/events', async (request, reply) => {
    session.requireCookieAuth(request);
    const user = request.authUser!;
    const { runId } = request.params as { runId: string };
    const since = Number(queryString(request.query, 'since')) || 0;
    await streamRunEvents(request, reply, runId, since, (run) => run.userId === user.id);
  });

  app.get('/api/assistant/runs/active', async (request) => {
    session.requireCookieAuth(request);

    return { run: runs.getActiveRunForUser(request.authUser!.id) } satisfies ActiveAssistantRunResponse;
  });

  app.post('/api/assistant/runs/:runId/stop', async (request, reply) => {
    session.requireCookieAuth(request);
    const { runId } = request.params as { runId: string };
    const stopped = await runs.stop(runId, request.authUser!.id);

    if (!stopped) throw notFound('active assistant run');
    reply.status(202);

    return { stopped: true };
  });

  // --- Backward-compatible wrapper: same request, same response shape -----

  app.post('/api/assistant/chat/stream', async (request, reply) => {
    assertNotDemo('The AI assistant');
    session.requireCookieAuth(request);
    // Everything that can refuse (space/page access, key, runtime) happens in
    // here, BEFORE the response is hijacked below — a refusal is a plain JSON
    // error status, never a half-open NDJSON stream.
    const { runId, conversationId } = await startRunForRequest(request);

    reply.hijack();
    reply.raw.writeHead(200, ndjsonHeaders);

    const write = (event: AssistantStreamEvent): void => {
      if (!reply.raw.writableEnded && !reply.raw.destroyed) reply.raw.write(`${JSON.stringify(event)}\n`);
    };

    write({ type: 'conversation', conversationId });

    let closed = false;
    // See the /runs/:runId/events handler's own comment above: `unsubscribe`
    // must exist (even if not yet assigned) before `onEvent` can be called,
    // because runs.subscribe() below invokes it synchronously while
    // replaying — here that replay always includes at least the just-emitted
    // 'starting' status, and could include the terminal event too if the run
    // (mocked or genuinely instant) already finished by the time this
    // subscribes.
    let unsubscribe: (() => void) | null = null;

    const onEvent = (event: AssistantRunEvent): void => {
      if (closed || event.type === 'ping') return;
      const { seq: _seq, ...rest } = event;
      write(rest as AssistantStreamEvent);

      if (event.type === 'complete' || event.type === 'stopped' || event.type === 'error') {
        closed = true;
        unsubscribe?.();
        reply.raw.end();
      }
    };

    unsubscribe = runs.subscribe(runId, 0, onEvent) ?? (() => {});
    // Historically this route aborted the run when the request closed — that
    // was exactly the bug this round fixes (F5/navigation/idle-proxy killing
    // a run mid-thought). Now: only unsubscribe. The run keeps going; a
    // client can pick it back up via GET /runs/:runId/events?since=.
    request.raw.on('close', () => {
      if (!closed) {
        closed = true;
        unsubscribe?.();
      }
    });
  });

  app.post('/api/assistant/chat/:conversationId/stop', async (request, reply) => {
    session.requireCookieAuth(request);
    const { conversationId } = request.params as { conversationId: string };
    const active = runs.getActiveRunForConversation(conversationId);

    if (!active) throw notFound('active assistant run');
    const stopped = await runs.stop(active.runId, request.authUser!.id);

    if (!stopped) throw notFound('active assistant run');
    reply.status(202);

    return { stopped: true };
  });
}
