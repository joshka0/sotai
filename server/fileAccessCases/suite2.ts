

import { describe } from 'vitest';
import { fixture2 } from './fixture2.js';
import { cases2_0 } from './cases2_0.js';
import { cases2_1 } from './cases2_1.js';
import { cases2_2 } from './cases2_2.js';

export function suite2():void { describe('F-01: GET /files/:space/* follows page access and the share boundary',()=>{fixture2();cases2_0();cases2_1();cases2_2();}); }
