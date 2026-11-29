/**
 * The timers of task due reminders (ADR 0031): the scanner every 5 minutes and
 * the worker every 30 seconds. Each callback returns its run's promise, which
 * never rejects: a failed run is logged and the next tick tries again.
 */
import type { TaskReminderConfig } from './config.js';
import { scanDueTasks } from './scanner.js';
import { deliverReminders } from './worker.js';
import { withUnitSpan } from '../telemetry.js';

const SCAN_INTERVAL_MS = 300_000;

const WORKER_INTERVAL_MS = 30_000;

function reported(job: string, run: () => Promise<void>): () => Promise<void> {
  return () => withUnitSpan(`sotai.task_reminders.${job}`, run).catch((error: unknown) => console.error(`[task-reminders] ${job} run failed:`, error instanceof Error ? error.message : error));
}

/** Starts both timers; the returned function stops them. */
export function startTaskReminders(config: TaskReminderConfig): () => void {
  const scan = setInterval(reported('scan', () => scanDueTasks(config)), SCAN_INTERVAL_MS);
  const work = setInterval(reported('worker', () => deliverReminders(config)), WORKER_INTERVAL_MS);
  scan.unref();
  work.unref();
  console.log(`[task-reminders] scanning every ${SCAN_INTERVAL_MS / 60_000} minutes and delivering every ${WORKER_INTERVAL_MS / 1000} seconds; time zone ${config.timeZone}`);

  return () => {
    clearInterval(scan);
    clearInterval(work);
  };
}
