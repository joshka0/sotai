/**
 * The Markdown parse of an import page, in a worker thread (parse.ts). One
 * whole-document parse per task: the same tree as parseMarkdownAst, with no
 * chunk cuts, so reference definitions keep their meaning.
 */
import { parentPort } from 'node:worker_threads';
import { parseMarkdownAst } from '../markdownAst.js';
import { serveTasks } from '../offThread.js';

serveTasks(parentPort!, (body: string) => parseMarkdownAst(body));
