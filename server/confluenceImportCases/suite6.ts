

import { describe } from 'vitest';
import { fixture6 } from './fixture6.js';
import { cases6_0 } from './cases6_0.js';
import { cases6_1 } from './cases6_1.js';
import { cases6_2 } from './cases6_2.js';

export function suite6():void { describe('confluenceImport.ts: targetSpace bug fix (real PG + a real local mock server, no real Confluence)',()=>{fixture6();cases6_0();cases6_1();cases6_2();}); }
