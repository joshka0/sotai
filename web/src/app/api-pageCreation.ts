import type { CreatePageBody, PageMeta } from '@shared/contracts';
import { request } from './api-request';
import { notifyPageChanges } from './pageChanges';
import { EXPECTED_PRINCIPAL_HEADER } from '@shared/expectedPrincipal';

export const pageCreationApi = {
  createPage: async (body: CreatePageBody, expectedPrincipal?: string) => {
    const page = await request<PageMeta>('/api/pages', {
      method: 'POST', body: JSON.stringify(body),
      ...(expectedPrincipal === undefined ? {} : { headers: { [EXPECTED_PRINCIPAL_HEADER]: expectedPrincipal } }),
    });

    notifyPageChanges();

    return page;
  },
};
