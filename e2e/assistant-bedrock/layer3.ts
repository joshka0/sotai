import { Gate } from './gate.ts';
import { readTools } from './l3-tools.ts';
import { localTools } from './l3-local.ts';
import { agentTools } from './l3-agent.ts';
import { publicAsk } from './l3-public.ts';

export function layer3(g: Gate) { readTools(g); localTools(g); agentTools(g); publicAsk(g); }
