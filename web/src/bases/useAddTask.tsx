/**
 * "Add task" on the columns of a board (ADR 0018): the button shows only when the board can say where a new card
 * goes and the reader may put it there. The server names the folder: the one `file.inFolder` the base is limited
 * to (BaseQueryResponse.board.folder), and the key the view groups by. The reader's right is the folder's own
 * `create` right. A column's button opens the task title dialog; the page is created in the folder with the key set
 * to the column's value, typed as the column has it, and with no key in the "No value" column.
 */
import { lazy, Suspense, useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TreeNode } from '@shared/contracts';
import type { BaseQueryResponse } from '@shared/bases/types';
import { api } from '../app/api';
import { authorization } from '../app/authorization';
import { useApiErrorText } from '../app/errorText';
import { childDirOf } from '../app/sidebar/treeUtils';
import { taskTitle } from '../app/tasks/taskNames';
import type { BoardValue } from './model';

const TaskTitleDialog = lazy(() => import('./TaskTitleDialog'));

/** The id of the node that holds `dir` (a folder, or the page that owns the directory), if the tree has one. */
function nodeOfDir(nodes: TreeNode[], dir: string): string | undefined {
  for (const node of nodes) {
    if (childDirOf(node) === dir) return node.id;
    const found = nodeOfDir(node.children, dir);

    if (found !== undefined) return found;
  }

  return undefined;
}

export interface AddTask {
  /** Undefined when the board cannot add a card for this reader: the button is then not drawn. */
  onAddTask: ((value: BoardValue | null) => void) | undefined;
  /** The title dialog while it is open. */
  dialog: ReactNode;
  /** Why the last card could not be added, or null. */
  error: string | null;
}

export function useAddTask(space: string, pageId: string, board: BaseQueryResponse['board']): AddTask {
  const queryClient = useQueryClient();
  const errorText = useApiErrorText();
  const key = board?.key ?? null;
  const folder = key !== null ? (board?.folder ?? null) : null;
  const tree = useQuery({ queryKey: ['tree', space], queryFn: () => api.getTree(space), enabled: folder !== null });
  const folderId = folder !== null && tree.data ? nodeOfDir(tree.data.tree, folder) : undefined;
  const node = useQuery({ queryKey: ['node', folderId], queryFn: () => authorization.node(folderId!), enabled: folderId !== undefined, retry: false });
  const [column, setColumn] = useState<{ value: BoardValue | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(
    async (title: string, value: BoardValue | null) => {
      if (taskTitle(title) === '') return;
      setError(null);

      try {
        await api.createPage({
          space,
          parentPath: folder!,
          title: taskTitle(title),
          kind: 'doc',
          ...(value === null ? {} : { properties: { [key!]: value } }),
        });
        await queryClient.invalidateQueries({ queryKey: ['base', pageId] });
        void queryClient.invalidateQueries({ queryKey: ['tree', space] });
      } catch (err) {
        setError(errorText(err, 'sidebar.createPageFailed'));
      }
    },
    [space, pageId, folder, key, queryClient, errorText],
  );

  if (folder === null || node.data?.can.create !== true) return { onAddTask: undefined, dialog: null, error: null };

  return {
    onAddTask: (value) => setColumn({ value }),
    error,
    dialog: column && (
      <Suspense fallback={null}>
        <TaskTitleDialog
          request={{ initial: '', onSubmit: (title) => void create(title, column.value), onCancel: () => undefined }}
          onClose={() => setColumn(null)}
        />
      </Suspense>
    ),
  };
}
