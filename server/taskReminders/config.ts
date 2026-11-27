/** The configuration of task due reminders (docs/design/task-reminders.md, "Configuration"). */
import { agentServiceAudience, agentServiceUrl } from '../assistant/agentConfig.js';
import { loadEnv } from '../env.js';
import { canonicalZone, normalizeState } from './rules.js';

const DEFAULT_TIME_ZONE = 'Europe/Helsinki';

const DEFAULT_DONE_STATES = 'Done,Closed,Cancelled';

export interface TaskReminderConfig {
  /** AGENT_SERVICE_URL without a trailing slash. */
  serviceUrl: string;
  /** The event token's audience: AGENT_SERVICE_AUDIENCE, by default the service URL. */
  audience: string;
  /** The IANA zone of the reminder hour and of due dates. */
  timeZone: string;
  /** Normalized done states (rules.ts normalizeState). */
  doneStates: ReadonlySet<string>;
}

function timeZone(): string {
  const raw = process.env.TASK_REMINDER_TIME_ZONE?.trim() || DEFAULT_TIME_ZONE;

  try {
    return canonicalZone(raw);
  } catch {
    throw new Error(`TASK_REMINDER_TIME_ZONE is not a known IANA time zone: "${raw}". Set it to a zone such as ${DEFAULT_TIME_ZONE}.`);
  }
}

function doneStates(): ReadonlySet<string> {
  const raw = process.env.TASK_DONE_STATES ?? DEFAULT_DONE_STATES;
  const states = new Set(raw.split(',').map(normalizeState).filter((state) => state !== ''));

  if (states.size === 0) {
    throw new Error(`TASK_DONE_STATES names no state. Set it to comma-separated states, such as ${DEFAULT_DONE_STATES}, or leave it unset for that default.`);
  }

  return states;
}

/** The task rules: the time zone of due dates and the done states. Read whether or not reminders run, since `sotai_list_my_tasks` uses them too. */
export type TaskRuleSettings = Pick<TaskReminderConfig, 'timeZone' | 'doneStates'>;

/** Reads and checks TASK_REMINDER_TIME_ZONE and TASK_DONE_STATES; an invalid one throws with the variable's name. */
export function taskRuleSettings(): TaskRuleSettings {
  loadEnv();

  return { timeZone: timeZone(), doneStates: doneStates() };
}

/**
 * Reads and checks the reminder settings; an invalid one throws with the
 * variable's name, so the server refuses to start. Returns null when
 * AGENT_SERVICE_URL is empty: then no scanner and no worker run.
 */
export function taskReminderConfig(): TaskReminderConfig | null {
  const settings = taskRuleSettings();
  const serviceUrl = agentServiceUrl();

  return serviceUrl ? { serviceUrl, audience: agentServiceAudience(serviceUrl), ...settings } : null;
}
