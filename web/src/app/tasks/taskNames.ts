/** What the task features share (ADR 0018): the folder that holds task pages and the title a task page may have. */

/** The space folder that holds task pages. */
export const TASKS_FOLDER = 'Tasks';

/** One line, no characters that break `[[target|label]]`. Empty when nothing is left. */
export function taskTitle(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/[[\]|]/g, '').replace(/\s+/g, ' ').trim();
}
