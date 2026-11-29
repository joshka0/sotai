/**
 * `npm run check:integrations`: the deploy check (ADR 0042 preflight). Runs every integration check once,
 * prints a summary line, and exits 0 when all are ok, 1 when one fails, 2 when none fails but one could
 * not finish. It reads the server's environment and needs no database. With no Entra configuration it has
 * nothing to check and exits 0.
 */
import { deployExitCode } from './checks.pure.js';
import { runIntegrationChecks } from './run.js';

// Each failing or unknown check has already written its own line with the reason and the fix (store.ts).
const states = (await runIntegrationChecks()).checks.map(check => check.state);

const count = (state: string) => states.filter(s => s === state).length;

console.log(states.length === 0
  ? '[integration-health] no integration is configured: nothing to check.'
  : `[integration-health] ${states.length} checks: ${count('ok')} ok, ${count('failing')} failing, ${count('unknown')} unknown.`);

process.exit(deployExitCode(states));
