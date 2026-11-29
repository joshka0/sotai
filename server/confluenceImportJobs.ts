import { randomUUID } from 'node:crypto';
import type { ConfluenceSource, ImportJob } from '../shared/contracts.js';
import { confluenceJobErrorCode, parseConfluenceUrl } from './confluenceImport.js';
import { runImportJob } from './confluenceImportRunner.js';
import { AuthorityLost, type ImportCaller } from './markdownImport/commit.js';
import { getStoredJob, insertJob, newJob, projectJob, sanitizeErrorMessage, setJob } from './importJobs.js';

export { getJob, getJobOwner } from './importJobs.js';

export interface ImportIdentity { name: string; email: string; lang?: string }

/** `caller` is the initiating credential: the job authenticates it again before each publication and acts as that actor. */
export async function startImportJob(source: ConfluenceSource, caller: ImportCaller, identity: ImportIdentity): Promise<ImportJob> {
  const job = newJob(randomUUID(), 'confluence', source.targetSpace ?? null);
  const id = job.id;
  await insertJob(job, caller.userId);
  void runImportJob(id, source, caller, identity).catch(async error => {
    const current = await getStoredJob(id);
    const report = current?.report ?? job.report;
    let title = 'Confluence page';

    try { const parsed = parseConfluenceUrl(source.pageUrl); title = parsed.pageId ?? parsed.titleGuess ?? title; } catch { /* invalid URL is reported below */ }

    if (error instanceof AuthorityLost) {
      await setJob(id, { status: 'error', currentTitle: null, error: 'The import stopped: its initiator can no longer write to the destination.', reasonCode: 'forbidden', report });

      return;
    }

    report.failed.push({ title, reason: sanitizeErrorMessage(error), reasonCode: 'source_failed' });
    await setJob(id, { status: 'error', currentTitle: null, error: sanitizeErrorMessage(error), reasonCode: 'source_failed', errorCode: confluenceJobErrorCode(error), report });
  }).catch(error => { console.error('[confluence-import] failed to persist job failure', id, sanitizeErrorMessage(error)); });

  return projectJob(job);
}
