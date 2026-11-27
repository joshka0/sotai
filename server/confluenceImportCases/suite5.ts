

import { describe } from 'vitest';
import { fixture5 } from './fixture5.js';
import { cases5_0 } from './cases5_0.js';
import { cases5_1 } from './cases5_1.js';

export function suite5():void { describe('round 16b: cell background colour -> palette token',()=>{fixture5();cases5_0();cases5_1();}); }
