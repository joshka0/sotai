import { Effect, Queue, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

type Zone = 'before' | 'into' | 'after';

type Emitted =
  | typeof Message.RowClicked.Type
  | typeof Message.FolderClicked.Type
  | typeof Message.RowToggled.Type
  | typeof Message.RowContextMenu.Type
  | typeof Message.RowActionClicked.Type
  | typeof Message.DragStarted.Type
  | typeof Message.DragOver.Type
  | typeof Message.DragLeft.Type
  | typeof Message.DragEnded.Type
  | typeof Message.Dropped.Type;

const ZONES: ReadonlySet<string> = new Set(['before', 'into', 'after']);

const rowOf = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('[data-tree-page-id]') : null);

const inside = (target: EventTarget | null, selector: string): boolean => target instanceof Element && target.closest(selector) !== null;

/** Which part of the row the pointer is over: the top and bottom quarters mean before and after, the middle means into. A row that cannot hold children has halves. */
const zoneAt = (row: HTMLElement, clientY: number): Zone => {
  if (row.dataset.folder === 'true') return 'into';
  const rect = row.getBoundingClientRect();

  if (rect.height <= 0) return 'into';
  const fraction = (clientY - rect.top) / rect.height;

  if (row.dataset.contain === 'true') return fraction < 0.25 ? 'before' : fraction > 0.75 ? 'after' : 'into';

  return fraction < 0.5 ? 'before' : 'after';
};

/**
 * One set of listeners for the whole tree, on its root: clicks, the context menu and drag and drop. A row carries data
 * attributes (`data-tree-page-id`, `data-folder-path`, `data-draggable`, `data-legal`), and the listeners read them,
 * so a large tree has no per-row handler. The listeners live and die with the tree root.
 */
export const TreeEvents = Mount.defineStream('SidebarTreeEvents', {
  args: { scope: Schema.Literals(['tree', 'agent']) },
  messages: [
    Message.RowClicked,
    Message.FolderClicked,
    Message.RowToggled,
    Message.RowContextMenu,
    Message.RowActionClicked,
    Message.DragStarted,
    Message.DragOver,
    Message.DragLeft,
    Message.DragEnded,
    Message.Dropped,
  ],
  execute: ({ element }) =>
    Stream.callback<Emitted>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const send = (message: Emitted) => Queue.offerUnsafe(queue, message);

          const onClick = (event: Event) => {
            const row = rowOf(event.target);

            if (!row || !(event instanceof MouseEvent)) return;
            const id = row.dataset.treePageId ?? '';
            const action = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-row-action]') : null;

            if (action && row.contains(action)) {
              const kind = action.dataset.rowAction;

              if (kind === 'toggle') send(Message.RowToggled({ id }));
              else if (kind === 'add' || kind === 'more') send(Message.RowActionClicked({ id, action: kind }));

              return;
            }

            if (inside(event.target, 'input, [data-no-open], [role="menu"]')) return;
            const folder = row.dataset.folderPath;
            send(folder === undefined ? Message.RowClicked({ id }) : Message.FolderClicked({ id, path: folder }));
          };

          const onContext = (event: Event) => {
            const row = rowOf(event.target);

            // A folder row and a row being renamed keep the browser's own menu.
            if (!row || row.dataset.context !== 'row') return;
            event.preventDefault();
            send(Message.RowContextMenu({ id: row.dataset.treePageId ?? '' }));
          };

          const onDragStart = (event: Event) => {
            const row = rowOf(event.target);

            if (!(event instanceof DragEvent) || !row || row.dataset.draggable !== 'true' || event.target !== row) return;
            event.stopPropagation();
            // Firefox refuses to start a drag unless some data is set.
            event.dataTransfer?.setData('text/plain', row.dataset.title ?? '');

            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
            send(Message.DragStarted({ id: row.dataset.treePageId ?? '' }));
          };

          const onDragOver = (event: Event) => {
            const row = rowOf(event.target);

            if (!(event instanceof DragEvent) || !row || !row.dataset.legal) return;
            const zone = zoneAt(row, event.clientY);
            const id = row.dataset.treePageId ?? '';

            // Only a drop that is allowed here is accepted: the cursor shows "no drop" everywhere else.
            if (!row.dataset.legal.split(',').includes(zone)) {
              send(Message.DragOver({ id, zone }));

              return;
            }

            event.preventDefault();

            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            send(Message.DragOver({ id, zone }));
          };

          const onDragLeave = (event: Event) => {
            const row = rowOf(event.target);

            if (!(event instanceof DragEvent) || !row) return;

            // The pointer crossing into a child of the row is not leaving it.
            if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
            send(Message.DragLeft({ id: row.dataset.treePageId ?? '' }));
          };

          const onDrop = (event: Event) => {
            const row = rowOf(event.target);

            if (!(event instanceof DragEvent) || !row || !row.dataset.legal) return;
            event.preventDefault();
            event.stopPropagation();
            const zone = zoneAt(row, event.clientY);

            if (ZONES.has(zone)) send(Message.Dropped({ id: row.dataset.treePageId ?? '', zone }));
          };

          const onDragEnd = () => send(Message.DragEnded());

          const listeners: ReadonlyArray<readonly [string, (event: Event) => void]> = [
            ['click', onClick],
            ['contextmenu', onContext],
            ['dragstart', onDragStart],
            ['dragover', onDragOver],
            ['dragleave', onDragLeave],
            ['drop', onDrop],
            ['dragend', onDragEnd],
          ];

          for (const [type, listener] of listeners) element.addEventListener(type, listener);

          return () => {
            for (const [type, listener] of listeners) element.removeEventListener(type, listener);
          };
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});
