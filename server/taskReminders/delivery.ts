/**
 * The request to the agent service (docs/design/task-reminders.md, "Request to
 * the agent service"): `POST <AGENT_SERVICE_URL>/api/sotai/events` with an
 * event token. The request ends after 60 seconds, well before the 2-minute
 * claim: a timeout, a status other than 200 or a body that is not the result
 * map is no result for every event of the request.
 */
import { z } from 'zod';
import { signSotaiEvents } from '../auth/runGrant.js';
import type { TaskReminderConfig } from './config.js';

export const REQUEST_TIMEOUT_MS = 60_000;

export interface TaskDueEvent {
  /** The outbox row id: every retry of one reminder carries it. */
  id: string;
  kind: 'task_due';
  due: string;
  user: { id: string; entraOid: string | null };
  page: { id: string; title: string; url: string };
}

/** The service's answer for one event. Anything other than `delivered` or `no_chat` is retried. */
export type EventResult = 'delivered' | 'no_chat' | 'retry';

const responseSchema = z.object({ results: z.record(z.string(), z.unknown()) });

function eventResult(value: unknown): EventResult {
  return value === 'delivered' || value === 'no_chat' ? value : 'retry';
}

/**
 * Sends the events in one request. Returns each event's result, or null when
 * the request gave none (`reason` says why, without any event content).
 */
export async function postEvents(config: TaskReminderConfig, events: readonly TaskDueEvent[]): Promise<{ results: Map<string, EventResult> } | { results: null; reason: string }> {
  const token = await signSotaiEvents(config.audience);
  let response: Response;
  let body: unknown;

  try {
    response = await fetch(`${config.serviceUrl}/api/sotai/events`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (response.status !== 200) {
      await response.body?.cancel();

      return { results: null, reason: `status ${response.status}` };
    }

    body = await response.json();
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';

    return { results: null, reason: timedOut ? `no answer within ${REQUEST_TIMEOUT_MS / 1000} s` : 'request failed' };
  }

  const parsed = responseSchema.safeParse(body);

  if (!parsed.success) return { results: null, reason: 'response is not a result map' };

  return { results: new Map(events.map((event) => [event.id, eventResult(parsed.data.results[event.id])])) };
}
