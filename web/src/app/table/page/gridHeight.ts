import { Effect, Queue, Schema, Stream } from 'effect';
import { Command, Mount } from 'foldkit';
import { clampGridHeight, gridHeightAfterKey, readGridHeight, writeGridHeight } from '../../../tables/gridHeight';
import { Message } from './message';
import type { Model } from './model';
import type { Result } from './result';

export const LoadGridHeight = Command.define('LoadNativeTableGridHeight', {
  args: { pageId: Schema.String },
  messages: [Message.LoadedGridHeight],
  execute: ({ pageId }) => Effect.sync(() => Message.LoadedGridHeight({ height: readGridHeight(pageId) })),
});

const SaveGridHeight = Command.define('SaveNativeTableGridHeight', {
  args: { pageId: Schema.String, height: Schema.NullOr(Schema.Number) },
  messages: [Message.Completed],
  execute: ({ pageId, height }) => Effect.sync(() => {
    writeGridHeight(pageId, height);

    return Message.Completed();
  }),
});

/** Lives while the height handle is dragged: reports the pointer, and ends on pointer up or pointer cancel. */
export const HeightDragEvents = Mount.defineStream('NativeTableHeightDragEvents', {
  messages: [Message],
  execute: () => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    const onMove = (event: Event) => { if (event instanceof PointerEvent) Queue.offerUnsafe(queue, Message.MovedHeightDrag({ y: event.clientY })); };

    const onUp = () => { Queue.offerUnsafe(queue, Message.EndedHeightDrag()); };

    const onCancel = () => { Queue.offerUnsafe(queue, Message.CancelledHeightDrag()); };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }), release => Effect.sync(release)).pipe(Effect.flatMap(() => Effect.never))),
});

/** A drag starts from the height on screen, whether or not one is saved. */
const shownHeight = (model: Model): number => model.gridHeight ?? model.viewportHeight;

const saved = (model: Model, height: number | null): Result => ({
  model: { ...model, gridHeight: height, heightDrag: null },
  commands: [SaveGridHeight({ pageId: model.pageId, height })],
});

export const startedHeightDrag = (model: Model, y: number): Result => ({
  model: { ...model, heightDrag: { startY: y, startHeight: shownHeight(model), before: model.gridHeight, moved: false } },
});

export const movedHeightDrag = (model: Model, y: number): Result => {
  const drag = model.heightDrag;

  if (!drag) return { model };

  return { model: { ...model, gridHeight: clampGridHeight(drag.startHeight + y - drag.startY), heightDrag: { ...drag, moved: drag.moved || y !== drag.startY } } };
};

export const endedHeightDrag = (model: Model): Result => {
  const drag = model.heightDrag;

  if (!drag) return { model };

  return drag.moved ? saved(model, model.gridHeight) : { model: { ...model, heightDrag: null } };
};

export const cancelledHeightDrag = (model: Model): Result => {
  const drag = model.heightDrag;

  return drag ? { model: { ...model, gridHeight: drag.before, heightDrag: null } } : { model };
};

export const resetGridHeight = (model: Model): Result => saved(model, null);

export const pressedHeightKey = (model: Model, key: string): Result => {
  const next = gridHeightAfterKey(key, shownHeight(model));

  return next === undefined ? { model } : saved(model, next);
};
