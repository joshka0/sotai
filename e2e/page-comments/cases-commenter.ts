// F26-F48: the commenter role and page-level threads (ADR 0021). The kernel
// `Comment` action decides who writes; resolving needs the edit right.
import { type World } from './client.ts';
import { type Case } from './evidence.ts';
import { rolesCases } from './cases-commenter-roles.ts';
import { reachCases } from './cases-commenter-reach.ts';
import { credentialCases } from './cases-commenter-credentials.ts';
import { pageLevelTargetCases } from './cases-page-level-target.ts';
import { pageLevelLifecycleCases } from './cases-page-level-lifecycle.ts';
import { readingCases } from './cases-commenter-reading.ts';
import { panelCases } from './cases-commenter-panel.ts';

export const commenterCases = (w: World): Case[] => [
  ...rolesCases(w), ...reachCases(w), ...credentialCases(w), ...pageLevelTargetCases(w), ...pageLevelLifecycleCases(w), ...readingCases(w), ...panelCases(w),
];
