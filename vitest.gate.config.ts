import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

/** Gate files are named `*.gate.ts` so `npm test` never picks them up. */
export default mergeConfig(
  base,
  defineConfig({ test: { include: ['server/**/*.gate.ts'], testTimeout: 120_000, hookTimeout: 120_000 } }),
);
