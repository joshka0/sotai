// Content cases (I, A, H, E, X, S). Each phase starts from its own instance
// state; cases inside a phase run in order and share that state.

import { Gate, type Ctx, type Phase } from './gate.ts';
import { firstRun } from './first-run.ts';
import { templateAndRequests } from './template.ts';
import { importReport } from './import-report.ts';
import { access } from './access.ts';
import { help } from './help.ts';
import { trashAcceptance } from './trash-acceptance.ts';
import { rootAcceptance } from './root-acceptance.ts';
import { sessionAcceptance } from './session-acceptance.ts';
import { shellAcceptance } from './shell-acceptance.ts';
import { nativeBoardAcceptance } from './board-native-acceptance.ts';
import { boardExportAcceptance } from './board-export-acceptance.ts';
import { nativeTableAcceptance } from './table-native-acceptance.ts';

export type { Phase } from './gate.ts';

export function phases(c: Ctx): Phase[] {
  const g = new Gate(c);
  firstRun(g); templateAndRequests(g); importReport(g); access(g); help(g);
  trashAcceptance(g); rootAcceptance(g); sessionAcceptance(g); shellAcceptance(g);
  nativeBoardAcceptance(g);
  boardExportAcceptance(g);
  nativeTableAcceptance(g);

  return g.phases;
}
