import type { Case } from '../theme/evidence.ts';
import type { BrowserGate } from './browser.ts';
import type { FakeEntra } from './fakeEntra.ts';
import type { Env, Stack } from './stack.ts';
import type { World } from './world.ts';

export interface Ctx { stack: Stack; fake: FakeEntra; folder: string; browser: BrowserGate }

/** One server instance and the cases that run against it. `ids` lets `--only` skip the instance. */
export interface Group {
  name: string;
  ids: string[];
  env?: Env;
  /** Needs the built frontend (web/dist) and Chromium. */
  browser?: boolean;
  /** False: do not sign the bootstrap admin up, so the instance has no account (default true). */
  bootstrap?: boolean;
  cases: (w: World, c: Ctx) => Case[];
}
