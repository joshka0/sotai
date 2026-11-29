import type { BoardCollabSession } from '../boardRoom';
import { orderedElementsFromMap } from '../boardYdoc';
import { isReactable, reactionKey } from '../reactionsModel';
import type { createAcceptedBoardWrites } from './acceptedWrites';
import type { BoardEditor } from './editor';
import { canStartEdit, CanvasAction, Message, type Model } from './model';

export function createBoardReactionAction(options: {
  active: () => boolean;
  model: () => Model | null;
  room: () => BoardCollabSession | null;
  editor: () => BoardEditor | null;
  writes: ReturnType<typeof createAcceptedBoardWrites>;
  message: (message: Message) => void;
}) {
  return (id: string, emoji: string): boolean => {
    const model = options.model();
    const currentRoom = options.room();
    const editor = options.editor();

    if (!options.active() || !model || !canStartEdit(model) || model.gesture || model.imageJob || !currentRoom || !editor) return false;
    const flushed = options.writes.flush(editor);

    if (flushed?.type === 'failed' || flushed?.type === 'waiting') {
      options.message(Message.ActionFailed({ reason: 'failed' }));

      return false;
    }

    const target = orderedElementsFromMap(currentRoom.elements).find(element => element.id === id);

    if (!target || !isReactable(target)) return false;
    const userId = currentRoom.user.id ?? `guest:${currentRoom.user.name}`;
    const active = !currentRoom.reactions.has(reactionKey(id, emoji, userId));
    const accepted = options.writes.stageAction(model, CanvasAction.Reaction({ id, emoji, userId, active }), 1);
    options.message(Message.ReactionRequested({ accepted }));

    return true;
  };
}
