

import { describe } from 'vitest';
import { fixture7 } from './fixture7.js';
import { cases7_0 } from './cases7_0.js';
import { cases7_1 } from './cases7_1.js';

export function suite7():void { describe('resolveImportAuth (round 22b: saved Confluence credentials -- credentialId / save=true)',()=>{fixture7();cases7_0();cases7_1();}); }
