// Spike (malleable UI): where the sidebar layout is kept. One value per person on this browser.
// A server copy (a column behind PATCH /api/me/preferences) is the adoption step; see the design note.
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { Message } from './message';

export const layoutKey = (subject: string): string => `sotai:sidebar-layout:${subject}`;

/** Reads this person's layout. A missing or damaged value arrives as it is; `normalizeLayout` decides. */
export const LoadLayout = Command.define('SidebarLoadLayout', {
  args: { subject: Schema.String },
  messages: [Message.LoadedLayout],
  execute: ({ subject }) => Effect.sync(() => {
    let layout: typeof Message.LoadedLayout.Type['layout'] = null;

    try { const raw = localStorage.getItem(layoutKey(subject)); layout = raw === null ? null : JSON.parse(raw); } catch { layout = null; }

    return Message.LoadedLayout({ subject, layout });
  }),
});

/** Writes this person's layout. A full or blocked storage keeps it in memory only. */
export const SaveLayout = Command.define('SidebarSaveLayout', {
  args: { subject: Schema.String, json: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ subject, json }) => Effect.sync(() => {
    try { localStorage.setItem(layoutKey(subject), json); } catch { /* storage unavailable */ }

    return Message.EffectFinished();
  }),
});
