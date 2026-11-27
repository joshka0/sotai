import type { AgentGate } from './gate.ts';
import { policyParity } from './policy.ts';
import { accessParity } from './access.ts';
import { streamParity } from './streams.ts';

export function parity(g: AgentGate) {
  policyParity(g); accessParity(g); streamParity(g);
}
