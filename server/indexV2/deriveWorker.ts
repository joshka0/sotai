/**
 * The index derivation of a long content row, in a worker thread (derive.ts).
 * One row per task; its output is the Derived value the index writes.
 */
import { parentPort } from 'node:worker_threads';
import { serveTasks } from '../offThread.js';
import { deriveIndex, type ContentInput } from './deriveKind.js';

serveTasks(parentPort!, (input: ContentInput) => deriveIndex(input));
