import type { Group } from './types.ts';
import { mainCases } from './signin-main.ts';
import { errorCases } from './signin-errors.ts';
import { flowCases } from './signin-flows.ts';
import { demoCases, freshCases } from './signin-other.ts';
import { uiCases } from './sync-ui.ts';
import { LINK_ENV, linkCases, linkOffCases } from './link-microsoft.ts';

const NO_ENTRA = { ENTRA_TENANT_ID: null, ENTRA_CLIENT_ID: null, ENTRA_CLIENT_SECRET: null, ENTRA_ISSUER: null, ENTRA_GRAPH_URL: null };

const PROXY = { TRUST_PROXY: 'true' }; // each browser sends its own X-Forwarded-For

export const signInGroups: Group[] = [
  { name: 'signin-microsoft', ids: ['S1', 'S2', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10', 'R10'], env: PROXY, browser: true, cases: (w, c) => [...mainCases(w, c), ...errorCases(w, c), ...flowCases(w, c)] },
  // No account yet: the first-account form is on offer, and Microsoft is off.
  { name: 'signin-fresh', ids: ['S3', 'S5', 'S10'], env: NO_ENTRA, browser: true, bootstrap: false, cases: freshCases },
  { name: 'signin-demo', ids: ['S4'], browser: true, cases: demoCases },
  { name: 'sync-ui', ids: ['G14'], browser: true, cases: uiCases },
  { name: 'link-microsoft', ids: ['L1','L3','L4','L5','L6','L7','L8','L9','L10','L11','L12','L13','L14','L15','L16','L17','L18','L19','L20','L21','L22','L23','L24','L25','L26','L27','L28','L29','L30'], env: LINK_ENV, browser: true, cases: linkCases },
  { name: 'link-microsoft-off', ids: ['L2'], env: NO_ENTRA, browser: true, cases: linkOffCases },
];
