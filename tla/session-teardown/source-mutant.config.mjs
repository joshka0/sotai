import { defineConfig, mergeConfig } from 'vitest/config';
import { createHash } from 'node:crypto';
import path from 'node:path';
import base from '../../vitest.config.ts';

const target = path.resolve(import.meta.dirname, '../../web/src/app/fk/agentSurface/pageAgent.ts');
const guard = 'if (!now || now.generation !== origin.generation || now.lifetime !== origin.lifetime) {';

export default mergeConfig(base, defineConfig({
  plugins: [{
    name: 'session-teardown-page-agent-response-mutant',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0] !== target) return;
      if (code.split(guard).length !== 2) throw new Error('The page-agent response guard must occur exactly once');
      const mutated = code.replace(guard, 'if (!now) {');
      const hash = text => createHash('sha256').update(text).digest('hex');
      const receipt = { target, mutation: 'remove captured generation and lifetime comparisons', occurrences: 1, originalSha256: hash(code), mutatedSha256: hash(mutated) };
      const executed = `process.stdout.write(${JSON.stringify('SESSION_TEARDOWN_SOURCE_MUTANT ' + JSON.stringify(receipt) + '\n')});\n`;
      return { code: executed + mutated, map: null };
    },
  }],
}));
