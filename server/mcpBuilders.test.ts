

import { describe } from 'vitest';
import { registerFixture } from './mcpBuilders/fixture.js';
import { registerCreate } from './mcpBuilders/create.js';
import { registerUpdate } from './mcpBuilders/update.js';
import { registerTables } from './mcpBuilders/tables.js';

describe('MCP builders: forms, table columns and views (real PG)',()=>{registerFixture();registerCreate();registerUpdate();registerTables();});
