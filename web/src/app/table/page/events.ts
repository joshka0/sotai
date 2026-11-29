import { Effect, Queue, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { parseClipboardGrid } from '../../../tables/clipboard';
import { Message } from './message';
import { SHEET_REFETCH_MS } from './workbookTiming';
import { openSession, type TableSession } from './session';

const Identity = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.String,
  username: Schema.optional(Schema.String),
  color: Schema.String,
  colorLight: Schema.String,
});

const NAVIGATION_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Tab',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Enter',
  'Escape',
  'Delete',
  'Backspace',
  'F2',
  ' ',
]);

const EDITOR_KEYS = new Set(['Tab', 'Enter', 'Escape']);

const cellOf = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('[data-grid-cell]') : null);

const inEditor = (target: EventTarget | null): boolean => target instanceof Element && target.closest('[data-grid-editor]') !== null;

const inControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest('[data-grid-control]') !== null;

/** One listener per event on the grid root, so 10,000 rows cost no per-cell handlers. Composition keys stay with the IME. */
export const GridEvents = Mount.defineStream('NativeTableGridEvents', {
  messages: [Message],
  execute: ({ element }) =>
    Stream.callback<Message>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const send = (message: Message) => {
            Queue.offerUnsafe(queue, message);
          };

          const scroller = element.querySelector<HTMLElement>('[data-grid-scroller]');
          let frame = 0;
          let pressed = false;

          const onScroll = () => {
            if (frame !== 0 || !scroller) return;
            frame = requestAnimationFrame(() => {
              frame = 0;
              send(Message.Scrolled({ top: scroller.scrollTop, left: scroller.scrollLeft }));
            });
          };

          const measure = () => {
            if (scroller) send(Message.Resized({ width: scroller.clientWidth, height: scroller.clientHeight }));
          };

          const onPointerDown = (event: Event) => {
            if (!(event instanceof PointerEvent) || event.button !== 0 || inEditor(event.target) || inControl(event.target)) return;
            const cell = cellOf(event.target);

            if (!cell?.dataset.rowId || !cell.dataset.colId) return;
            pressed = true;
            const onCheckbox = event.target instanceof Element && event.target.closest('[data-grid-check]') !== null;
            send(Message.CellPressed({ rowId: cell.dataset.rowId, colId: cell.dataset.colId, shift: event.shiftKey, onCheckbox }));
          };

          const onPointerOver = (event: Event) => {
            if (!pressed) return;
            const cell = cellOf(event.target);

            if (cell?.dataset.rowId && cell.dataset.colId) send(Message.CellEntered({ rowId: cell.dataset.rowId, colId: cell.dataset.colId }));
          };

          const onPointerUp = () => {
            if (pressed) {
              pressed = false;
              send(Message.PointerReleased());
            }
          };

          const onDoubleClick = (event: Event) => {
            if (inEditor(event.target) || inControl(event.target)) return;
            const head = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-grid-head]') : null;

            if (head?.dataset.colId) {
              send(Message.HeaderDoublePressed({ colId: head.dataset.colId }));

              return;
            }

            const cell = cellOf(event.target);

            if (cell?.dataset.rowId && cell.dataset.colId) send(Message.CellDoublePressed({ rowId: cell.dataset.rowId, colId: cell.dataset.colId }));
          };

          const onKeyDown = (event: Event) => {
            if (!(event instanceof KeyboardEvent) || event.isComposing || inControl(event.target)) return;
            const editing = inEditor(event.target);
            const mod = event.ctrlKey || event.metaKey;
            const key = event.key;

            if (editing) {
              const isOptionKey =
                (key === 'ArrowUp' || key === 'ArrowDown') && event.target instanceof Element && event.target.closest('[data-grid-options]') !== null;

              if (!EDITOR_KEYS.has(key) && !isOptionKey) return;

              // Tab moves between the two fields of the link panel.
              if (key === 'Tab' && event.target instanceof Element && event.target.closest('[data-link-editor]')) return;

              // Enter in a long text box adds a line. Only Cmd or Ctrl+Enter reaches the page.
              if (key === 'Enter' && !mod && event.target instanceof HTMLTextAreaElement) return;

              // The input leaves the DOM at the next render. Focus moves first, so no key lands on the body in between.
              if (EDITOR_KEYS.has(key) && element instanceof HTMLElement) element.focus({ preventScroll: true });
            } else {
              if (mod && (key === 'c' || key === 'v' || key === 'x')) return;
              const printable = key.length === 1 && !mod && !event.altKey;
              const command = mod && (key.toLowerCase() === 'a' || key.toLowerCase() === 'z');

              if (!NAVIGATION_KEYS.has(key) && !printable && !command) return;
            }

            event.preventDefault();
            send(Message.KeyPressed({ key, shift: event.shiftKey, mod, inEditor: editing }));
          };

          // `update` owns the checkbox value. The native toggle would leave the DOM out of step with the model.
          // Focus stays on the grid, so its keys keep working after a click on a checkbox.
          const onMouseDown = (event: Event) => {
            if (!(event.target instanceof Element) || !event.target.closest('[data-grid-check]') || !(element instanceof HTMLElement)) return;
            event.preventDefault();
            element.focus({ preventScroll: true });
          };

          const onClick = (event: Event) => {
            if (!(event.target instanceof Element)) return;

            if (event.target.closest('[data-grid-check]')) event.preventDefault();
            const expand = event.target.closest<HTMLElement>('[data-row-expand]');

            if (expand?.dataset.rowId) send(Message.OpenedRow({ rowId: expand.dataset.rowId }));
          };

          // The table menu replaces the browser's menu on a cell, a header, a row gutter and the add-column cell.
          const onContextMenu = (event: Event) => {
            if (!(event instanceof MouseEvent) || !(event.target instanceof Element) || inEditor(event.target)) return;
            const cell = cellOf(event.target);
            const head = event.target.closest<HTMLElement>('[data-grid-head]');
            const gutter = event.target.closest<HTMLElement>('[data-grid-gutter]');
            const add = event.target.closest('[data-grid-add]');
            const place = { x: event.clientX, y: event.clientY };

            if (cell?.dataset.rowId && cell.dataset.colId)
              send(Message.OpenedTableMenu({ ...place, target: 'cell', rowId: cell.dataset.rowId, colId: cell.dataset.colId }));
            else if (head?.dataset.colId) send(Message.OpenedTableMenu({ ...place, target: 'head', rowId: null, colId: head.dataset.colId }));
            else if (gutter?.dataset.rowId) send(Message.OpenedTableMenu({ ...place, target: 'gutter', rowId: gutter.dataset.rowId, colId: null }));
            else if (add) send(Message.OpenedTableMenu({ ...place, target: 'add', rowId: null, colId: null }));
            else return;
            event.preventDefault();
          };

          // A block of cells pasted while focus is in the table but outside the grid and outside any field opens the paste preview.
          // A paste in the grid stays a direct write, and a single cell is an ordinary paste.
          const onDocumentPaste = (event: Event) => {
            const target = event.target;

            if (!(event instanceof ClipboardEvent) || event.defaultPrevented || !(target instanceof Element)) return;

            // The add-row line sits inside the grid but is not a cell: a paste there is a paste outside the grid.
            if ((element.contains(target) && !target.closest('[data-grid-add-row]')) || target.closest('input, textarea, select, [contenteditable]')) return;

            if (!element.closest('[data-native-table]')?.contains(target)) return;
            const text = event.clipboardData?.getData('text/plain') ?? '';
            const grid = parseClipboardGrid(text);

            if (grid.length < 2 && (grid[0]?.length ?? 0) < 2) return;
            event.preventDefault();
            send(Message.PastedOutsideGrid({ text }));
          };

          const onCopy = (event: Event) => {
            if (inEditor(event.target) || inControl(event.target)) return;
            event.preventDefault();
            send(Message.CopyRequested());
          };

          const onPaste = (event: Event) => {
            if (!(event instanceof ClipboardEvent) || inEditor(event.target) || inControl(event.target)) return;
            event.preventDefault();
            send(Message.Pasted({ text: event.clipboardData?.getData('text/plain') ?? '' }));
          };

          const observer = new ResizeObserver(measure);

          if (scroller) observer.observe(scroller);
          scroller?.addEventListener('scroll', onScroll, { passive: true });
          element.addEventListener('pointerdown', onPointerDown);
          element.addEventListener('pointerover', onPointerOver);
          window.addEventListener('pointerup', onPointerUp);
          window.addEventListener('pointercancel', onPointerUp);
          element.addEventListener('dblclick', onDoubleClick);
          element.addEventListener('click', onClick);
          element.addEventListener('contextmenu', onContextMenu);
          document.addEventListener('paste', onDocumentPaste);
          element.addEventListener('mousedown', onMouseDown);
          element.addEventListener('keydown', onKeyDown);
          element.addEventListener('copy', onCopy);
          element.addEventListener('paste', onPaste);
          measure();

          return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            scroller?.removeEventListener('scroll', onScroll);
            element.removeEventListener('pointerdown', onPointerDown);
            element.removeEventListener('pointerover', onPointerOver);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            element.removeEventListener('dblclick', onDoubleClick);
            element.removeEventListener('click', onClick);
            element.removeEventListener('contextmenu', onContextMenu);
            document.removeEventListener('paste', onDocumentPaste);
            element.removeEventListener('mousedown', onMouseDown);
            element.removeEventListener('keydown', onKeyDown);
            element.removeEventListener('copy', onCopy);
            element.removeEventListener('paste', onPaste);
          };
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});

/** Owns the collaboration room for the life of the element, and reports the doc once per frame at most. */
export const TableRoom = Mount.defineStream('NativeTableRoom', {
  args: { key: Schema.String, pageId: Schema.String, identity: Identity },
  messages: [Message],
  execute: ({ key, pageId, identity }) =>
    Stream.callback<Message>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const session: TableSession = openSession(key, pageId, identity);
          let frame = 0;

          const publish = () => {
            frame = 0;
            const state = session.read();
            Queue.offerUnsafe(
              queue,
              Message.DocChanged({
                doc: state.doc,
                seeded: state.seeded,
                invalid: state.invalid,
                nowMs: Date.now(),
                ...(state.reason === undefined ? {} : { reason: state.reason }),
              }),
            );
          };

          const stop = session.onChange(() => {
            if (frame === 0) frame = requestAnimationFrame(publish);
          });

          publish();

          return () => {
            cancelAnimationFrame(frame);
            stop();
            session.close();
          };
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});

/** Refetches the other sheets that formulas read. It runs while the view mounts it: only a table with such a formula. */
export const SheetRefresh = Mount.defineStream('NativeTableSheetRefresh', {
  args: { key: Schema.String },
  messages: [Message],
  execute: () =>
    Stream.callback<Message>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const timer = setInterval(() => Queue.offerUnsafe(queue, Message.TickedSheets()), SHEET_REFETCH_MS);

          return () => clearInterval(timer);
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});
