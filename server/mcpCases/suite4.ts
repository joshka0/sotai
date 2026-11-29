

import { describe } from 'vitest';
import { fixture4 } from './fixture4.js';
import { cases4_0 } from './cases4_0.js';
import { cases4_1 } from './cases4_1.js';

export function suite4():void { describe('server/mcp.ts — search and fetch (ChatGPT deep research format; real fs + real PG)',()=>{fixture4();cases4_0();cases4_1();}); }
