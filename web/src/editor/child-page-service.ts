/**
 * `EditorServices.createChildPage`, backing paste-chooser.ts's "insert as a link"
 * branch. It never touches app/api.ts beyond the existing createPage/updatePage.
 */
import type { QueryClient } from '@tanstack/react-query';
import { api } from '../app/api';
import type { EditorServices } from './editor-services';
import { childPageDir } from './paths';

export function createChildPageService(space: string, pagePath: string, queryClient: QueryClient): EditorServices['createChildPage'] {
  return async ({ markdown, title }) => {
    try {
      const meta = await api.createPage({ space, parentPath: childPageDir(pagePath), title, kind: 'doc' });
      await api.updatePage(meta.id, { markdown });
      queryClient.invalidateQueries({ queryKey: ['tree', space] });

      return { id: meta.id, path: meta.path, title: meta.title };
    } catch {
      return null;
    }
  };
}
