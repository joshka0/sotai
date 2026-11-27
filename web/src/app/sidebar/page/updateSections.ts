import { Predicate } from 'effect';
import { emptySearchQuery, formatSearchQuery } from '@shared/searchQuery';
import { WaitChangesClose } from './command';
import { Message } from './message';
import { type Model } from './model';
import { UndoChange } from './rowCommands';
import { canEdit } from './selectors';
import { withStored } from './tree';
import { Out, type Result } from './types';

/** The tags section, the `.agent` section and the undo list. */
export const sectionUpdate = (model: Model, message: Message): Result | null => {
  const stored = model.stored;

  switch (message._tag) {
    case 'ToggledTags': return stored ? withStored(model, { tagsOpen: !stored.tagsOpen }, 'tagsOpen') : { model };
    case 'ToggledAgent': return stored ? withStored(model, { agentOpen: !stored.agentOpen }, 'agentOpen') : { model };
    case 'ToggledTagNode': return stored ? withStored(model, {
      tagsExpanded: stored.tagsExpanded.includes(message.tag) ? stored.tagsExpanded.filter(tag => tag !== message.tag) : [...stored.tagsExpanded, message.tag],
    }, 'tagsExpanded') : { model };
    case 'PickedTag': return { model, outs: [Out.CloseMobile(), Out.OpenSearch({ query: formatSearchQuery({ ...emptySearchQuery(), tags: [message.tag] }) })] };
    case 'ChangesHovered': {
      const sequence = model.changesSequence + 1;

      if (message.open) return { model: { ...model, popup: { _tag: 'Changes' }, changesSequence: sequence } };

      return { model: { ...model, changesSequence: sequence }, commands: [WaitChangesClose({ sequence })] };
    }

    case 'ChangesCloseDue': return message.sequence === model.changesSequence && Predicate.isTagged(model.popup, 'Changes') ? { model: { ...model, popup: null } } : { model };
    case 'UndoRequested': {
      const id = message.id ?? model.changes?.[0]?.id;

      if (!id || model.undoing || !canEdit(model)) return { model };

      return { model: { ...model, undoing: true }, commands: [UndoChange({ space: model.context.space, locale: model.context.locale, id, activeId: model.context.activeId })] };
    }

    default: return null;
  }
};
