

import { describe } from 'vitest';
import { fixture3 } from './fixture3.js';
import { cases3_0 } from './cases3_0.js';
import { cases3_1 } from './cases3_1.js';

export function suite3():void { describe('server/mcp.ts — sotai_table_* tools (real fs + real PG, in-memory MCP transport)',()=>{fixture3();cases3_0();cases3_1();}); }
