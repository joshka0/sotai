import { quoteString } from '@shared/bases/expr';
import type { BaseConfig } from '@shared/bases/types';
import { serializeBaseConfig } from '@shared/bases/writer';
import { TASKS_FOLDER } from '../tasks/taskNames';

/** The front matter key a task's state is in (ADR 0018): `status` is the wiki's own publish key. */
export const TASK_STATE_KEY = 'state';

/** The `.base` text of a task board: the `.md` pages of `Tasks/` as a board of their `state`, and as a table. */
export function taskBoardSource(): string {
  const config: BaseConfig = {
    filters: { and: [`file.inFolder(${quoteString(TASKS_FOLDER)})`, 'file.ext == "md"'] },
    formulas: {},
    properties: {},
    summaries: {},
    views: [
      {
        type: 'board',
        name: 'Board',
        groupBy: { property: `note.${TASK_STATE_KEY}`, direction: 'ASC' },
        columns: ['Todo', 'In progress', 'Done'],
        order: ['file.name', 'note.assignee', 'note.due'],
      },
      { type: 'table', name: 'All tasks', order: ['file.name', `note.${TASK_STATE_KEY}`, 'note.assignee', 'note.due'] },
    ],
  };

  return serializeBaseConfig(config);
}
