

import { describe } from 'vitest';
import { fixture1 } from './fixture1.js';
import { cases1_0 } from './cases1_0.js';
import { cases1_1 } from './cases1_1.js';
import { cases1_2 } from './cases1_2.js';
import { cases1_3 } from './cases1_3.js';

export function suite1():void { describe('confluenceWhiteboard.ts: the pure converter (no network, synthetic fixtures)',()=>{fixture1();cases1_0();cases1_1();cases1_2();cases1_3();}); }
