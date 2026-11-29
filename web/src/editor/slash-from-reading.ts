/**
 * Reading mode has no editor, so «/» cannot open the insert menu there. For somebody who may edit, typing «/» while
 * the page itself has focus switches to Live edit and opens the menu at the end of the page, on a new empty line.
 */
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { EditorView } from '@codemirror/view';

/** Something that takes the key for itself: a field, a control, an open dialog or menu. */
const TAKES_KEYS = 'input, textarea, select, button, a[href], summary, [contenteditable], [role="textbox"], [role="combobox"], [role="menu"], [role="listbox"]';

const OPEN_DIALOG = 'dialog[open], [role="dialog"], [role="alertdialog"]';

/** A dialog on screen. Panels that stay mounted while hidden, such as the assistant, do not count. */
function dialogShown(): boolean {
  return Array.from(document.querySelectorAll(OPEN_DIALOG)).some((el) =>
    typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.closest('[hidden]') === null,
  );
}

/**
 * Calls `onSlash` for a bare «/» typed in Reading while the page content or the page body has focus. Inside a field,
 * a control or a dialog, and with a modifier key, the key is left alone.
 */
export function useSlashFromReading(enabled: boolean, content: RefObject<HTMLElement | null>, onSlash: () => void): void {
  const latest = useRef(onSlash);
  latest.current = onSlash;
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const onPage = target === document.body || target === document.documentElement || (target !== null && content.current?.contains(target) === true);

      if (!onPage || (target !== null && target.closest(TAKES_KEYS)) || dialogShown()) return;
      event.preventDefault();
      latest.current();
    };

    document.addEventListener('keydown', onKeyDown);

    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled, content]);
}

/** Types «/» on a new empty line at the end of the page: a blank line stands between it and the text before it. */
export function typeSlashAtEnd(view: EditorView): void {
  const end = view.state.doc.length;
  const trailing = /\n*$/.exec(view.state.doc.sliceString(0, end))![0].length;
  const lead = end === 0 ? '' : '\n'.repeat(Math.max(0, 2 - trailing));
  view.focus();
  view.dispatch({
    changes: { from: end, insert: `${lead}/` },
    selection: { anchor: end + lead.length + 1 },
    userEvent: 'input.type',
    scrollIntoView: true,
  });
}
