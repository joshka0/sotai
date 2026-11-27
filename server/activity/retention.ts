import type { FastifyBaseLogger } from 'fastify';
import { query } from '../db/pool.js';
import { AUDIT_DAY_MS, auditRetentionCutoff } from './rules.pure.js';
import { withUnitSpan } from '../telemetry.js';

export async function deleteExpiredAudit(nowMs: number): Promise<void> {
  await query('DELETE FROM audit_log WHERE at < $1::timestamptz', [new Date(auditRetentionCutoff(nowMs)).toISOString()]);
}

/** Owns one daily timer and waits for the current delete when stopped. */
export class AuditRetention {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running: Promise<void> | undefined;
  private stopped = false;

  constructor(private readonly log: Pick<FastifyBaseLogger, 'error'>) {}

  private run(): Promise<void> {
    if (this.stopped) return Promise.resolve();

    if (this.running) return this.running;
    this.running = withUnitSpan('sotai.audit.retention', () => deleteExpiredAudit(Date.now())).catch(() => {
      this.log.error('Activity retention cleanup failed; the next daily attempt remains scheduled');
    }).finally(() => { this.running = undefined; });

    return this.running;
  }

  async start(): Promise<void> {
    if (this.stopped || this.timer) return;
    this.timer = setInterval(() => { void this.run(); }, AUDIT_DAY_MS);
    this.timer.unref();
    await this.run();
  }

  async stop(): Promise<void> {
    this.stopped = true;

    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    await this.running;
  }
}
