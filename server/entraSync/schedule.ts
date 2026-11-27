/** The scheduled run: every ENTRA_SYNC_INTERVAL_MINUTES, only when Entra is configured and the interval is not 0. */
import { authConfig } from '../auth/config.js';
import { runSync } from './run.js';
import { withUnitSpan } from '../telemetry.js';

/** Starts the timer; the returned function stops it. Returns undefined when nothing is scheduled. */
export function startEntraSync(): (() => void) | undefined {
  const entra = authConfig().entra;

  if (!entra || entra.syncIntervalMinutes === 0) return undefined;

  const timer = setInterval(() => {
    withUnitSpan('sotai.entra.sync', () => runSync({ trigger: 'schedule' })).catch(error => console.error('[entra-sync] scheduled run crashed:', error instanceof Error ? error.message : error));
  }, entra.syncIntervalMinutes * 60_000);

  timer.unref();
  console.log(`[entra-sync] scheduled every ${entra.syncIntervalMinutes} minutes`);

  return () => clearInterval(timer);
}
