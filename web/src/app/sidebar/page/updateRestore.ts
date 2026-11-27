import { Data } from 'effect';
// Spike (malleable UI): Cmd-Z and Cmd-Shift-Z put back UI state of the open space (`RestoredUi`).
// The host sends it, never the agent surface. Only the fields in the patch change; each one is saved as the
// person's own change would be. A patch for another space changes nothing.
import { SaveStored } from './command';
import { SaveLayout } from './layoutCommand';
import { ApplyTheme, ApplyWidth } from './settingsCommand';
import { normalizeLayout } from './layout.pure';
import { type Message } from './message';
import { type Model, type Stored } from './model';
import { type Commands, type Result } from './types';

const STORED_KEYS = ['expanded', 'tagsOpen', 'tagsExpanded', 'agentOpen', 'agentExpanded'] as const;

export const restoreUpdate = (model: Model, message: Extract<Message, Data.TaggedEnum<{ 'RestoredUi': {  } }>>): Result => {
  if (message.space !== model.context.space) return { model };
  const { patch } = message;
  const commands: Array<Commands[number]> = [];
  let stored = model.stored;

  if (stored) {
    const next: Stored = { ...stored };

    for (const key of STORED_KEYS) {
      const value = patch[key];

      if (value === undefined) continue;
      Object.assign(next, { [key]: Array.isArray(value) ? [...value] : value });
      commands.push(SaveStored({ space: stored.space, key, json: JSON.stringify(value) }));
    }

    stored = next;
  }

  const layout = patch.layout === undefined ? model.layout : normalizeLayout(patch.layout);

  if (patch.layout !== undefined) commands.push(SaveLayout({ subject: model.context.subject, json: JSON.stringify(layout) }));
  const theme = patch.theme ?? model.browser?.theme ?? null;
  const width = patch.width ?? model.browser?.width ?? null;
  const browser = theme !== null && width !== null ? { theme, width } : model.browser;

  if (patch.theme != null) commands.push(ApplyTheme({ theme: patch.theme }));

  if (patch.width != null) commands.push(ApplyWidth({ width: patch.width }));

  return {
    model: {
      ...model, stored, layout, browser,
      dialog: model.dialog?._tag === 'Settings' ? { ...model.dialog,
        theme: patch.theme ?? model.dialog.theme, width: patch.width ?? model.dialog.width } : model.dialog,
      popup: patch.popup === undefined ? model.popup : patch.popup,
      layoutEditor: patch.layoutEditor ?? model.layoutEditor,
    },
    commands,
  };
};
