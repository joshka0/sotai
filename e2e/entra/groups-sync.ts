import type { Group } from './types.ts';
import { reconcileCases } from './sync-reconcile.ts';
import { convertCases } from './sync-convert.ts';
import { faultCases } from './sync-faults.ts';
import { accessCases } from './sync-access.ts';
import { holdGroups } from './sync-hold.ts';
import { raceCases } from './sync-race.ts';
import { scheduleGroups } from './sync-schedule.ts';
import { fixCases } from './sync-fixes.ts';
import { removalGroup } from './sync-removal.ts';
import { staleGroups } from './sync-stale.ts';
import { staleUiGroups } from './sync-stale-ui.ts';
import { unreportedGroups } from './sync-unreported.ts';
import { retireGroups } from './sync-retire.ts';
import { retireWireGroups } from './sync-retire-wire.ts';
import { keepGroups } from './sync-keep.ts';
import { historyCases, lockCases, podCases, refusalCases } from './sync-fixes-runs.ts';

export const syncGroups: Group[] = [
  {
    name: 'sync-reconcile', ids: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G12', 'X1', 'X2', 'X3'],
    // G7 leaves a refusal that every later run repeats, so it runs last.
    cases: (w, c) => [...reconcileCases(w, c), ...convertCases(w, c), ...faultCases(w, c), ...accessCases(w, c)].sort((a, b) => Number(a.id === 'G7') - Number(b.id === 'G7')),
  },
  // TRUST_PROXY=true: each simulated client sends its own X-Forwarded-For, so Better Auth's per-address limit does not throttle 150 sign-ins.
  { name: 'sync-race', ids: ['G10', 'G11', 'R11'], env: { TRUST_PROXY: 'true' }, cases: raceCases },
  // Fix round 1. R6 leaves a standing refusal in every later run, so it has its own instance.
  { name: 'fix-sync', ids: ['R1', 'R4', 'R5', 'R7'], env: { TRUST_PROXY: 'true' }, cases: fixCases }, // R4 and R5 sign in through the fake Microsoft
  { name: 'fix-refusal', ids: ['R6'], cases: refusalCases },
  { name: 'fix-history', ids: ['R9'], cases: historyCases },
  { name: 'fix-lock', ids: ['T2'], cases: lockCases },
  { name: 'fix-pods', ids: ['R2'], cases: podCases },
  // Fix round 2: C1, C2, N1, N2.
  ...staleGroups, ...staleUiGroups, ...unreportedGroups, removalGroup, ...retireGroups,
  // Fix round 3: N3, N4.
  ...retireWireGroups, ...keepGroups,
  ...holdGroups,
  ...scheduleGroups,
];
