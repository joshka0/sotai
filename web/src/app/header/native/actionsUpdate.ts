import { isStarred } from '../../stars';
import { CreateForm, OpenFilePicker, ReplaceFile, ToggleStar } from './actionsCommand';
import { FocusControl } from './command';
import { type Message } from './message';
import { type Model } from './model';
import { type Commands, type Result } from './update';

export const MORE_TRIGGER = 'header-more-actions';

/** The page actions of the header: the star, the More actions menu on a phone, Create form and Replace file. Null for a message that is not its own. */
export const actionsUpdate = (model: Model, message: Message): Result | null => {
  const actions = model.actions;
  const target = model.context.actions;
  const locale = model.context.locale;
  const set = (next: Partial<typeof actions>, commands: Commands = []): Result => ({ model: { ...model, actions: { ...actions, ...next } }, commands });

  switch (message._tag) {
    case 'GotStars': return JSON.stringify(actions.stars) === JSON.stringify(message.stars) ? { model } : set({ stars: message.stars });
    case 'StarToggled': return !target ? { model } : { model, commands: [ToggleStar({ id: target.pageId, starred: !isStarred(actions.stars ?? undefined, 'page', target.pageId) })] };
    case 'MoreToggled': return !target ? { model } : set({ more: !actions.more });
    case 'MoreClosed': return actions.more ? set({ more: false }, message.restoreFocus ? [FocusControl({ id: MORE_TRIGGER })] : []) : { model };
    case 'FormRequested': return !target || !target.canEdit || !target.table || actions.creatingForm ? { model }
      : set({ creatingForm: true }, [CreateForm({ pageId: target.pageId, space: target.space, locale })]);
    case 'FormSettled': {
      // A form that was made after the person left the page is made, but takes nobody anywhere.
      if (!target || target.pageId !== message.pageId) return { model };
      const next = set({ creatingForm: false });

      return message.created === null ? next : { ...next, outs: [{ _tag: 'Navigate', url: `/s/${target.space}/p/${message.created}` }] };
    }

    case 'ReplaceRequested': return !target || !target.canEdit || !target.fileActions || actions.replacing ? { model } : { model, commands: [OpenFilePicker()] };
    case 'FileChosen': return !target || !target.canEdit || !target.fileActions || actions.replacing ? { model }
      : set({ replacing: true }, [ReplaceFile({ pageId: target.pageId, space: target.space, file: message.file, locale })]);
    case 'ReplaceSettled': return target?.pageId === message.pageId ? set({ replacing: false }) : { model };
    default: return null;
  }
};
