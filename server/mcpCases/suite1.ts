

import { describe } from 'vitest';
import { fixture1 } from './fixture1.js';
import { cases1_0 } from './cases1_0.js';

export function suite1():void { describe('server/mcp.ts — server identity',()=>{fixture1();cases1_0();}); }
