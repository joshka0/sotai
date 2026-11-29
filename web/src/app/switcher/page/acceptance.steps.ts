// Fixtures for the switcher tests (docs/foldkit/switcher-failures.md): a ready model, the scene, and the Mount steps of an open palette.
import * as Dialog from '@foldkit/ui/dialog';
import { Effect, Schema } from 'effect';
import { Command as FoldkitCommand } from 'foldkit';
import { Command, Mount, all, expectAll, given, role, selector, type, within } from 'foldkit/scene';
import type { HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import '../../i18n/register';
import { GuardInput, Message as PaletteMessage } from '../../fk/kit/command';
import { Message } from './message';
import { RunSearch, SetCaret, WaitForSearch } from './command';
import type { Model, RecentPage, SavedSearch, SearchHit, SpaceSummary } from './model';
import { init, update } from './update';
import { view } from './view';

export const PALETTE_ID = 'switcher-acceptance';

export const INPUT_ID = `${PALETTE_ID}-input`;

export const SPACES: ReadonlyArray<SpaceSummary> = [
  { slug: 'demo', name: 'Demo Wiki', myRole: 'editor' },
  { slug: 'ops', name: 'Operations Handbook', myRole: 'viewer' },
];

export const SAVED: ReadonlyArray<SavedSearch> = [{ id: 's1', name: 'Ops runbooks', query: 'tag:runbook', space: 'ops' }];

export const RECENTS: ReadonlyArray<RecentPage> = [
  { space: 'ops', id: 'r9', title: 'Old runbook', visitedAt: '2026-10-30T10:00:00.000Z' },
  { space: 'demo', id: 'r1', title: 'Team roster', visitedAt: '2026-10-29T10:00:00.000Z' },
];

export const hit = (overrides: Partial<SearchHit> = {}): SearchHit => ({
  id: 'h1', space: 'demo', title: 'Runbook', snippet: 'How we deploy', kind: 'doc', tags: [], ...overrides,
});

type Flags = { space?: string; memberships?: Readonly<Record<string, string>>; locale?: string; query?: string };

/** A switcher as the root opens it, with the lists a finished load would leave. */
export function readyModel(flags: Flags = {}, overrides: Partial<Model> = {}): Model {
  const opened = init({
    id: PALETTE_ID, space: 'demo', subject: 'owner', memberships: {}, locale: 'en', query: '', ...flags,
  });

  return { ...opened.model, spaces: SPACES, saved: SAVED, recents: RECENTS, recentsChecked: true, ...overrides };
}

export const t = (locale: string) => (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT(locale, 'app')(key, values));

export const switcherScene = {
  update,
  view: (model: Model, h: HtmlBuilder<Message>) => view(model, { t: t(model.locale) }, h),
};

/** The Mounts an open palette holds: its dialog's resources and the composition guard on the box. */
export const openMounts = () => Mount.resolveAll(
  [Dialog.AcquireResources({ id: PALETTE_ID, focusSelector: `#${INPUT_ID}` }), Dialog.Message.SucceededAcquireResources()],
  // The box's guard is mapped to the parent inside `render`, so its result is already a parent Message.
  [GuardInput(), Message.GotPalette({ message: PaletteMessage.CompletedEffect() })],
);

/** The palette's own Commands are not exported; these definitions match them by name so a scene can resolve them. */
const paletteCommand = (name: string) => FoldkitCommand.define(name, {
  args: { id: Schema.String }, messages: [PaletteMessage.CompletedEffect], execute: () => Effect.succeed(PaletteMessage.CompletedEffect()),
});

export const FocusCommandInput = paletteCommand('FocusCommandInput');

export const RevealCommandItem = paletteCommand('RevealCommandItem');

/** The steps that follow a close: the dialog closes, the extra Commands run, and the palette's Mounts end. */
export const closedWith = (...resolvers: ReadonlyArray<readonly [unknown, unknown]>) => [
  Command.resolveAllExact([Dialog.CloseDialog({ id: PALETTE_ID }), Dialog.Message.CompletedCloseDialog()], ...(resolvers as never[])),
  Mount.expectEnded(Dialog.AcquireResources({ id: PALETTE_ID, focusSelector: `#${INPUT_ID}` })),
  Mount.expectEnded(GuardInput()),
  Command.expectNone(),
];

/** Resolves what a key (a Command result is lifted by the scene, so it is the palette's own message)  or a clear leaves pending: the box regains focus, the active row scrolls into view. */
export const settlePalette = () => Command.resolveAll(
  [FocusCommandInput, PaletteMessage.CompletedEffect()],
  [RevealCommandItem, PaletteMessage.CompletedEffect()],
);

export { Command };

export const palette = selector('.kit-command');

export const box = within(palette, role('combobox'));

export const option = (name: string | RegExp) => within(palette, role('option', { name }));

export const selectedOptions = () => expectAll(all.selector('.kit-command [role="option"][aria-selected="true"]'));

export const opened = (flags: Parameters<typeof readyModel>[0] = {}, overrides: Partial<Model> = {}) => [given(readyModel(flags, overrides)), openMounts()] as const;

/** The debounce, then the search: a query change waits, the wait ends, and the search runs. */
export const due = (version: number) => [WaitForSearch({ version }), Message.SearchDue({ version })] as const;

export const search = (version: number, query: string, space = '') => RunSearch({ version, query, space });

export const found = (version: number, query: string, ...hits: ReadonlyArray<ReturnType<typeof hit>>) => Message.LoadedSearch({ version, query, hits });

/** Types a word and resolves its search with the hits. */
export const typeAndFind = (word: string, hits: ReadonlyArray<ReturnType<typeof hit>>, version = 1, space = '') => [
  type(box, word), Command.resolveAllExact(due(version), [search(version, word, space), found(version, word, ...hits)]),
] as const;

export const requested = (commands: ReadonlyArray<{ name: string; args?: unknown }> | undefined) => (commands ?? []).map(command => ({ name: command.name, args: command.args }));

export const command = (instance: { name: string; args?: unknown }) => ({ name: instance.name, args: instance.args });

export const chip = (name: string | RegExp) => within(palette, role('button', { name }));

export const caret = (at: number | null) => [SetCaret({ id: INPUT_ID, caret: at }), Message.EffectFinished()] as const;

