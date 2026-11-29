

import { describe } from 'vitest';
import { fixture1 } from './fixture1.js';
import { cases1_0 } from './cases1_0.js';
import { cases1_1 } from './cases1_1.js';

export function suite1():void { describe('tag pages and the space-wide rename (real PG, real git)',()=>{fixture1();cases1_0();cases1_1();}); }
