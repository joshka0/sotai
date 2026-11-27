

import { describe } from 'vitest';
import { fixture1 } from './fixture1.js';
import { cases1_0 } from './cases1_0.js';
import { cases1_1 } from './cases1_1.js';

export function suite1():void { describe('F-05: the assistant authorizes the client-supplied space before it loads anything (real PG, fastify inject, mocked Cursor SDK)',()=>{fixture1();cases1_0();cases1_1();}); }
