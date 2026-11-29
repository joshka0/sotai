/** Tells the sidebar that a successful structural mutation may have changed the personal undo stack. */
export const PAGE_CHANGES_EVENT = 'sotai:page-changes';

export function notifyPageChanges(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PAGE_CHANGES_EVENT));
}
