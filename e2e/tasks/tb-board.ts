// Board fixtures of the Add task cases (TB09-TB11).
import { type Locator, type Page } from '@playwright/test';

/** The `.base` text of a board view over `filters` (YAML lines under `filters:`), grouped by `groupBy`. */
export function boardOver(filters: string[], groupBy: string, extra: string[] = []) {
  return [...(filters.length ? ['filters:', ...filters] : []), ...extra, 'views:', '  - type: board', '    name: Board', '    groupBy:', `      property: ${groupBy}`, '      direction: ASC', '    order:', '      - file.name', ''].join('\n');
}

export const inFolder = (dir: string) => `    - 'file.inFolder("${dir}")'`;

export const ONE_FOLDER = ['  and:', inFolder('Tasks')];

export const ONE_FOLDER_MD = ['  and:', inFolder('Tasks'), '    - \'file.ext == "md"\''];

/** A column of the board by its label; the No value column by its header text. */
export function column(page: Page, label: string): Locator {
  return label === 'No value' ? page.locator('[data-board-column]').filter({ has: page.locator('header', { hasText: /^\s*No value/ }) }).first() : page.locator(`[data-board-column="${label}"]`);
}

export const addTaskButton = (scope: Page | Locator) => scope.getByRole('button', { name: 'Add task', exact: true });

/** Clicks Add task in a column, types the title in the task title dialog and confirms with Enter. */
export async function addTask(page: Page, label: string, title: string) {
  await addTaskButton(column(page, label)).click();
  const field = page.getByLabel('Task title');
  await field.waitFor({ timeout: 15_000 });
  await field.fill(title);
  await field.press('Enter');
}
