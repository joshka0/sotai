/**
 * The Markdown import worker (ADR 0015, ADR 0019). It runs after the manifest
 * passed every input check: it creates the fresh import folder, then commits
 * pages parents first. A page failure is recorded and independent pages go on;
 * a descendant of a failed page is skipped; a lost authority or a lost root
 * folder stops the job. The conversion deadline also stops a parse in
 * progress. Attachments are hashed here, outside the authorization queue.
 * Report entries name pages by title only (D6).
 */
import * as path from 'node:path';
import { MARKDOWN_IMPORT_LIMITS, type ImportReasonCode, type UploadAssetResponse } from '../../shared/contracts.js';
import { prepareAsset, safeAttachmentName, type PreparedAsset } from '../assetPublish.js';
import { getStoredJob, sanitizeErrorMessage, setJob, type StoredImportJob } from '../importJobs.js';
import { AuthorityLost, DestinationLost, commitPage, createImportRoot, type ImportCaller } from './commit.js';
import { planPage, type PagePlan } from './convert.js';
import type { ManifestEntry } from './manifest.js';
import { SourceIndex } from './resolve.js';
import { PageFailure } from './text.js';

export interface ImportTarget { space: string; targetPath: string; name: string }

const SKIP_REASONS: Record<'reserved' | 'unsupported' | 'unreferenced', [ImportReasonCode, string]> = {
  reserved: ['reserved_file', 'Hidden, template, configuration and platform files are not imported.'],
  unsupported: ['unsupported_file', 'Tables, forms, bases, canvases and boards are not imported from Markdown files.'],
  unreferenced: ['unreferenced_file', 'No imported page links to this file.'],
};

const depth = (source: string) => source.split('/').length;

/** The page parents of `source` in the input: `plan.md` is the parent of `plan/child.md`. */
function pageParents(source: string, pages: Map<string, ManifestEntry>): string[] {
  const parts = source.split('/');
  const out: string[] = [];

  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/').toLowerCase();

    for (const ext of ['.md', '.markdown']) if (pages.has(dir + ext)) out.push(pages.get(dir + ext)!.path);
  }

  return out;
}

export async function runMarkdownImport(jobId: string, caller: ImportCaller, target: ImportTarget, manifest: ManifestEntry[]): Promise<void> {
  const deadlineAt = Date.now() + MARKDOWN_IMPORT_LIMITS.conversionMs;
  const deadline = AbortSignal.timeout(MARKDOWN_IMPORT_LIMITS.conversionMs);
  const job = (await getStoredJob(jobId))!;
  const save = (patch: Partial<StoredImportJob> = {}) => setJob(jobId, { report: job.report, warnings: job.warnings, attachments: job.attachments, bytes: job.bytes, ...patch });
  const index = new SourceIndex(manifest);
  const pages = manifest.filter((entry) => entry.role === 'page').sort((a, b) => depth(a.path) - depth(b.path) || (a.path < b.path ? -1 : 1));
  const byLower = new Map(pages.map((entry) => [entry.path.toLowerCase(), entry]));
  const title = (entry: ManifestEntry) => path.posix.basename(entry.path);

  try {
    await setJob(jobId, { status: 'running', total: pages.length });

    for (const entry of manifest) {
      if (entry.role === 'reserved' || entry.role === 'unsupported') {
        const [reasonCode, reason] = SKIP_REASONS[entry.role];
        job.report.skipped.push({ title: title(entry), reason, reasonCode });
      }
    }

    const rootId = await createImportRoot(caller, target.space, target.targetPath, target.name, { signal: deadline, at: deadlineAt });
    const assets = new Map<string, UploadAssetResponse>();
    const needed = new Set<string>();
    const outcome = new Map<string, 'committed' | 'failed'>();
    const plans = new Map<string, PagePlan>();

    const fail = (entry: ManifestEntry, label: string, reasonCode: ImportReasonCode, reason: string) => {
      outcome.set(entry.path, 'failed');
      job.report.failed.push({ title: label, reason, reasonCode });
    };

    const timedOut = () => save({ status: 'error', currentTitle: null, error: 'The import took longer than five minutes and was stopped.', reasonCode: 'timeout' });

    for (const entry of pages) {
      if (deadline.aborted) return await timedOut();

      if (pageParents(entry.path, byLower).some((parent) => outcome.get(parent) !== 'committed')) {
        outcome.set(entry.path, 'failed');
        job.report.skipped.push({ title: title(entry), reason: 'Its parent page could not be imported.', reasonCode: 'parent_failed' });
        await save();
        continue;
      }

      let plan: PagePlan;

      try {
        plan = await planPage(entry, index, deadline);
      } catch (error) {
        if (deadline.aborted) return await timedOut();

        if (!(error instanceof PageFailure)) throw error;
        fail(entry, title(entry), error.reasonCode, error.message);
        await save();
        continue;
      }

      plans.set(entry.path, plan);
      await setJob(jobId, { currentTitle: plan.title });
      const attachments = new Map<string, { asset: PreparedAsset; source?: string }>();

      try {
        for (const need of plan.needs.values()) {
          if (need.source) needed.add(need.source);

          if (!assets.has(need.key)) attachments.set(need.key, { asset: prepareAsset(need.bytes, safeAttachmentName(need.name)), source: need.source });
        }
      } catch {
        fail(entry, plan.title, 'attachment_failed', 'An attachment of this page could not be stored.');
        await save();
        continue;
      }

      if (deadline.aborted) return await timedOut();

      try {
        await commitPage(caller, job, target.space, rootId, { source: entry.path, title: plan.title, frontMatter: plan.frontMatter, cover: plan.cover, attachments, render: plan.render }, assets, { signal: deadline, at: deadlineAt });
        outcome.set(entry.path, 'committed');

        for (const warning of plan.warnings) job.warnings.push(`Page “${plan.title}”: ${warning}.`);
      } catch (error) {
        if (deadline.aborted) return await timedOut();

        if (error instanceof AuthorityLost || error instanceof DestinationLost) throw error;

        if (error instanceof PageFailure) fail(entry, plan.title, error.reasonCode, error.message);
        else fail(entry, plan.title, 'commit_failed', 'The page could not be saved.');
        await save();
      }
    }

    for (const entry of manifest) {
      if (entry.role === 'attachment' && !needed.has(entry.path)) {
        const [reasonCode, reason] = SKIP_REASONS.unreferenced;
        job.report.skipped.push({ title: title(entry), reason, reasonCode });
      }
    }

    for (const [source, plan] of plans) {
      if (outcome.get(source) !== 'committed') continue;

      if ([...plan.pageTargets].some((target) => outcome.get(target) !== 'committed')) job.warnings.push(`Page “${plan.title}”: it links to a page that was not imported.`);
    }

    if (deadline.aborted) return await timedOut();
    await save({ status: 'done', currentTitle: null, done: pages.length });
  } catch (error) {
    if (deadline.aborted) {
      await save({ status: 'error', currentTitle: null, error: 'The import took longer than five minutes and was stopped.', reasonCode: 'timeout' });
    } else if (error instanceof AuthorityLost) {
      await save({ status: 'error', currentTitle: null, reasonCode: 'forbidden', error: 'The import stopped: its initiator can no longer write to the destination.' });
    } else if (error instanceof DestinationLost) {
      await save({ status: 'error', currentTitle: null, reasonCode: 'destination_missing', error: 'The import stopped: its destination folder was deleted or moved to another space.' });
    } else {
      console.error('[markdown-import] job failed', jobId, sanitizeErrorMessage(error).slice(0, 200));
      await save({ status: 'error', currentTitle: null, reasonCode: 'commit_failed', error: 'The import stopped after an internal error.' });
    }
  }
}
