import { Predicate } from 'effect';
import { Command } from 'foldkit';
import { type NavigationEffect } from '../../fk/uiEffects';
import { Message as FolderMessage } from '../../folder/page/message';
import { init as initFolder, update as updateFolder, type Commands as FolderCommands, type Out as FolderOut } from '../../folder/page/update';
import { type QueryStore } from '../../sidebar/page/store';
import { FocusSection } from './command';
import { Message } from './message';
import { type Facts, type Model, type Role } from './model';
import { listingOf, pageOf, sameListing } from './rules';
import { moveSection, sectionElementId } from './sections';
import { BASES_READ, canEditOf, indexHomeOf } from './steps';

/** What this screen asks of the shell. The shell owns the New page and Access dialogs, so two modals never stack. */
export type Out = FolderOut | Readonly<{ _tag: 'OpenTaskBoard' }>;

export type Commands = ReadonlyArray<Command.Command<Message, never, QueryStore | NavigationEffect>>;

export type Result = Readonly<{ model: Model; commands?: Commands; outs?: ReadonlyArray<Out> }>;

const LOADING = { _tag: 'Loading' } as const;

const initialFacts: Facts = { history: LOADING, bases: {}, people: LOADING, assistant: LOADING, conversations: LOADING };

export const init = (flags: { space: string; locale: string; role: Role | null; dialogId: string }): Result => ({
  model: {
    space: flags.space, locale: flags.locale, role: flags.role, info: null, resolve: LOADING, tree: LOADING,
    facts: initialFacts, sections: { open: [], focus: '' }, guest: LOADING,
    folder: initFolder({ space: flags.space, path: '', locale: flags.locale, dialogId: flags.dialogId }).model,
  },
});

const lift = (commands: FolderCommands | undefined): Commands =>
  Command.mapMessages(commands ?? [], (message): Message => Message.Folder({ message }));

const delegate = (model: Model, message: FolderMessage): Result => {
  const result = updateFolder(model.folder, message);

  return { model: { ...model, folder: result.model }, commands: lift(result.commands), outs: result.outs };
};

/** The folder screen holds the space root as its listing: it follows what the tree and the space list say. */
const synced = (model: Model): Result => {
  const listing = listingOf(model);

  return sameListing(model.folder.listing, listing) ? { model } : delegate(model, FolderMessage.GotTree({ listing }));
};

const indexIdOf = (model: Model): string | null =>
  model.tree._tag === 'Ready' ? indexHomeOf(model.tree.overview, pageOf(model))?.id ?? null : null;

/** A new home page starts its history over; whatever the history said was about another page. */
const settled = (before: Model, next: Model): Result =>
  synced(indexIdOf(before) === indexIdOf(next) ? next : { ...next, facts: { ...next.facts, history: LOADING } });

const withFacts = (model: Model, facts: Partial<Facts>): Result => ({ model: { ...model, facts: { ...model.facts, ...facts } } });

/**
 * A fact that has its answer keeps it while a later read is still loading. The queries are shared: when another reader
 * fetches one again after a failure, it goes back to pending, and the steps would vanish until the second answer.
 * A new home page still starts its history over (`settled`).
 */
const answered = <A>(before: A | undefined, next: A): A =>
  Predicate.isTagged(next, 'Loading') && before !== undefined && !Predicate.isTagged(before, 'Loading') ? before : next;

const sectionsOf = (model: Model) => model.tree._tag === 'Ready' ? model.tree.overview.sections : [];

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ChangedLocale: ({ locale }) => delegate({ ...model, locale }, FolderMessage.ChangedLocale({ locale })),
  ChangedRole: ({ role }) => ({ model: { ...model, role } }),
  GotResolve: ({ resolve }) => settled(model, { ...model, resolve }),
  GotSpaces: ({ info }) => settled(model, { ...model, info }),
  GotTree: ({ tree }) => settled(model, { ...model, tree }),
  GotHistory: ({ id, first }) => model.tree._tag === 'Ready' && indexHomeOf(model.tree.overview, pageOf(model))?.id === id
    ? withFacts(model, { history: answered(model.facts.history, first) }) : { model },
  GotBase: ({ id, board }) => model.tree._tag === 'Ready' && model.tree.overview.baseIds.slice(0, BASES_READ).includes(id)
    ? withFacts(model, { bases: { ...model.facts.bases, [id]: answered(model.facts.bases[id], board) } }) : { model },
  GotPeople: ({ people }) => withFacts(model, { people: answered(model.facts.people, people) }),
  GotAssistant: ({ enabled }) => withFacts(model, { assistant: answered(model.facts.assistant, enabled) }),
  GotConversations: ({ count }) => withFacts(model, { conversations: answered(model.facts.conversations, count) }),
  GotMyAccess: ({ entries }) => ({ model: { ...model, guest: entries } }),
  Folder: ({ message: child }) => delegate(model, child),
  ToggledSection: ({ id }) => {
    if (!sectionsOf(model).some(row => row.id === id && row.expandable)) return { model };
    const open = model.sections.open.includes(id) ? model.sections.open.filter(value => value !== id) : [...model.sections.open, id];

    return { model: { ...model, sections: { ...model.sections, open } } };
  },
  FocusedSection: ({ id }) => sectionsOf(model).some(row => row.id === id) ? { model: { ...model, sections: { ...model.sections, focus: id } } } : { model },
  PressedSectionKey: ({ id, key }) => {
    const move = moveSection(sectionsOf(model), model.sections.open, id, key);

    if (move === null) return { model };
    const next: Model = { ...model, sections: { open: [...move.open], focus: move.focus } };
    const focus = move.focus === id ? [] : [FocusSection({ id: sectionElementId(move.focus) })];

    if (move.pick === null) return { model: next, commands: focus };
    const opened = delegate(next, FolderMessage.Open({ url: move.pick }));

    return { ...opened, commands: [...focus, ...(opened.commands ?? [])] };
  },
  PlannedBoard: () => model.tree._tag === 'Ready' && canEditOf(model) ? { model, outs: [{ _tag: 'OpenTaskBoard' }] } : { model },
  EffectFinished: () => ({ model }),
});
