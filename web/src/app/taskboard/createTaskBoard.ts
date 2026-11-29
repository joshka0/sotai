import type { PageMeta } from '@shared/contracts';
import { api } from '../api';
import { TASKS_FOLDER } from '../tasks/taskNames';
import { taskBoardSource } from './taskBoardSource';

/** The key whose people are notified: declared as a person in the space, it makes `assignee` a real assignment. */
const ASSIGNEE_KEY = 'assignee';

/**
 * Creates the task board (ADR 0018) as `Tasks/<title>.base`. The create-page API makes `Tasks/` when it is missing
 * and picks a free file name, so no page of the folder is touched. A space admin's board also declares `assignee`
 * as a person (`.folio/properties.json`), unless the space already gives that key a type: the declaration comes first,
 * so a refusal leaves nothing written. Someone who does not administer the space leaves the types alone.
 */
export async function createTaskBoard(input: { space: string; title: string; administersSpace: boolean }): Promise<PageMeta> {
  const { space, title, administersSpace } = input;

  if (administersSpace) {
    const current = await api.getSpacePropertyTypes(space);

    // The PUT replaces the whole file: send the merged view that GET returns, plus the new key.
    if (current.types[ASSIGNEE_KEY] === undefined) await api.updateSpacePropertyTypes(space, { types: { ...current.types, [ASSIGNEE_KEY]: 'person' } });
  }

  return api.createPage({ space, parentPath: TASKS_FOLDER, title, kind: 'base', base: taskBoardSource() });
}
