import type { ConfluenceImportRequest, ImportDestinationsResponse, ImportJob } from '@shared/contracts';
import { request } from './api-request';

export const importJobsApi = {
  startConfluenceImport: (body: ConfluenceImportRequest) =>
    request<ImportJob>('/api/import/confluence', { method: 'POST', body: JSON.stringify(body) }),
  getImportJob: (id: string) => request<ImportJob>(`/api/import/jobs/${encodeURIComponent(id)}`),
  /** Where a Markdown import may go in `space`: the space root, then the folders the caller can create pages in. */
  importDestinations: (space: string) => request<ImportDestinationsResponse>(`/api/import/markdown/destinations?space=${encodeURIComponent(space)}`),
};
