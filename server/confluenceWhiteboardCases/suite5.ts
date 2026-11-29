

import { describe } from 'vitest';
import { fixture5 } from './fixture5.js';
import { cases5_0 } from './cases5_0.js';

export function suite5():void { describe('confluenceWhiteboard: end-to-end through the normal import job (real PG, real git, mock Confluence)',()=>{fixture5();cases5_0();}); }
