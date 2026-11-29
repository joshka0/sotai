

import { describe } from 'vitest';
import { registerFixture } from './cases/fixture.js';
import { registerLifecycle } from './cases/lifecycle.js';
import { registerAccess } from './cases/access.js';

describe('trash service (trash round, real fs + real PG)',()=>{registerFixture();registerLifecycle();registerAccess();});
