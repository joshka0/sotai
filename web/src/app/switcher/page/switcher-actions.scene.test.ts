// Scene tests for the native quick switcher (SW-*, docs/foldkit/switcher-failures.md): saving, deleting, actions, permissions, analytics and operators.
import { beforeAll, describe, expect as vitestExpect, test } from 'vitest';
import { Effect, Layer } from 'effect';
import i18next from 'i18next';
import { all, click, expect, expectAll, role, scene, type, within } from 'foldkit/scene';
import { OfflineUnsupportedError } from '../../offline/createPage';
import { NavigationEffect, TrashEffects, type ToastNotice } from '../../fk/uiEffects';
import { CreateSaved, CreatePage, DeleteSaved, LoadSaved, Navigate, SwitcherEffects, TrackSearch } from './command';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { Command, SAVED, box, caret, closedWith, command, due, found, hit, opened, option, palette, readyModel, requested, search, switcherScene } from './acceptance.steps';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

describe('saving and deleting a saved search', () => {
  const pick = (model: Model, id: string) => update(model, Message.GotPalette({ message: { _tag: 'PickedItem', id } }));

  const finished = (flags: Parameters<typeof readyModel>[0], overrides: Partial<Model>): Model =>
    readyModel(flags, { search: { _tag: 'Done', query: 'zebra', hits: [hit()] }, ...overrides });

  test('SW-22 Save this search and Save as base show only after a finished search whose query parses to something', () => {
    scene(
      switcherScene,
      ...opened({ memberships: { demo: 'editor' } }),
      expect(option(/Save this search/)).not.toExist(),
      type(box, 'zebra'),
      expect(option(/Save this search/)).not.toExist(),
      expect(option(/Save as base/)).not.toExist(),
      Command.resolveAllExact(due(1), [search(1, 'zebra'), found(1, 'zebra', hit())]),
      expect(option(/Save this search/)).toExist(),
      expect(option(/Save as base/)).toExist(),
    );
  });

  test('SW-22 a finished search of a query that parses to nothing offers neither', () => {
    scene(
      switcherScene,
      ...opened({ memberships: { demo: 'editor' } }),
      type(box, '-'),
      Command.resolveAllExact(due(1), [search(1, '-'), found(1, '-')]),
      expect(option(/Save this search/)).not.toExist(),
      expect(option(/Save as base/)).not.toExist(),
    );
  });

  test('SW-23 the name starts as the query, cut to 80 characters', () => {
    const long = 'x'.repeat(100);
    vitestExpect(pick(finished({}, { query: 'zebra' }), 'save-search').model.saveName).toBe('zebra');
    vitestExpect(pick(finished({}, { query: long }), 'save-search').model.saveName).toBe('x'.repeat(80));
  });

  test('SW-23 Save stores the name and the scope it ran in: every space after an every-space run, the space after a pinned one', () => {
    const everySpace = update(pick(finished({}, { query: 'zebra' }), 'save-search').model, Message.SubmittedSave());
    vitestExpect(requested(everySpace.commands)).toEqual([command(CreateSaved({ name: 'zebra', query: 'zebra', space: null, locale: 'en' }))]);
    const pinnedModel = pick(finished({}, { query: 'zebra', searchSpace: 'demo' }), 'save-search').model;
    vitestExpect(requested(update(pinnedModel, Message.SubmittedSave()).commands)).toEqual([
      command(CreateSaved({ name: 'zebra', query: 'zebra', space: 'demo', locale: 'en' })),
    ]);
    const renamed = update(pinnedModel, Message.ChangedSaveName({ value: 'My zebras' })).model;
    vitestExpect(requested(update(renamed, Message.SubmittedSave()).commands)).toEqual([
      command(CreateSaved({ name: 'My zebras', query: 'zebra', space: 'demo', locale: 'en' })),
    ]);
  });

  test('SW-23 an empty name cannot save', () => {
    const model = update(pick(finished({}, { query: 'zebra' }), 'save-search').model, Message.ChangedSaveName({ value: '   ' })).model;
    vitestExpect(update(model, Message.SubmittedSave()).commands ?? []).toEqual([]);
    vitestExpect(update(model, Message.SubmittedSave()).model.savePending).toBe(false);
  });

  test('SW-20 Delete asks first, does not run the search, and Confirm deletes then refreshes the list', () => {
    const base = readyModel();
    const asked = update(base, Message.OpenedDelete({ search: SAVED[0]! }));
    vitestExpect(asked.model.query).toBe('');
    vitestExpect(requested(asked.commands).some((item) => item.name === 'SwitcherRunSearch' || item.name === 'SwitcherDeleteSaved')).toBe(false);
    const confirmed = update(asked.model, Message.ConfirmedDelete());
    vitestExpect(requested(confirmed.commands)).toEqual([command(DeleteSaved({ id: 's1', locale: 'en' }))]);
    const done = update(confirmed.model, Message.DeletedSaved({ id: 's1' }));
    vitestExpect(done.model.saved).toEqual([]);
    vitestExpect((done.commands ?? []).some((command) => command.name === 'SwitcherLoadSaved')).toBe(true);
    vitestExpect(LoadSaved().name).toBe('SwitcherLoadSaved');
  });

  test('SW-20 Confirm without a saved search to delete sends no delete, and a failure keeps the list', () => {
    vitestExpect(update(readyModel(), Message.ConfirmedDelete()).commands ?? []).toEqual([]);
    const asked = update(readyModel(), Message.OpenedDelete({ search: SAVED[0]! })).model;
    const failed = update(update(asked, Message.ConfirmedDelete()).model, Message.FailedDelete());
    vitestExpect(failed.model.saved).toEqual(SAVED);
    vitestExpect(failed.model.deletePending).toBe(false);
  });
});

describe('actions and permissions', () => {
  test('SW-26 editors get the create actions; theme, help and tour show for everyone', () => {
    scene(
      switcherScene,
      ...opened({ memberships: { demo: 'editor' } }),
      expect(option(/Create a page/)).toExist(),
      expect(option(/Create a data table/)).toExist(),
      expect(option(/Create a form/)).toExist(),
      expect(option(/New base/)).toExist(),
      expect(option(/New task board/)).toExist(),
      expect(option(/Toggle theme/)).toExist(),
      expect(option(/Tips/)).toExist(),
      expect(option(/Tours/)).toExist(),
    );
  });

  test('SW-26 a viewer gets no create action and no Save as base, but still the theme, help and tour', () => {
    scene(
      switcherScene,
      ...opened({ memberships: { demo: 'viewer' } }),
      expect(option(/Create a page/)).not.toExist(),
      expect(option(/Create a data table/)).not.toExist(),
      expect(option(/Create a form/)).not.toExist(),
      expect(option(/New base/)).not.toExist(),
      expect(option(/New task board/)).not.toExist(),
      expect(option(/Toggle theme/)).toExist(),
      expect(option(/Tips/)).toExist(),
      expect(option(/Tours/)).toExist(),
      type(box, 'zebra'),
      Command.resolveAllExact(due(1), [search(1, 'zebra'), found(1, 'zebra', hit())]),
      expect(option(/Save this search/)).toExist(),
      expect(option(/Save as base/)).not.toExist(),
    );
  });

  test('SW-26 the role comes from memberships, else from the space list', () => {
    // No membership entry: the space list says demo is an editor.
    scene(switcherScene, ...opened({ memberships: {} }), expect(option(/Create a page/)).toExist());
    // The space list says ops is a viewer.
    scene(switcherScene, ...opened({ space: 'ops', memberships: {} }), expect(option(/Create a page/)).not.toExist());
    // A membership wins over the space list.
    scene(switcherScene, ...opened({ memberships: { demo: 'viewer' } }), expect(option(/Create a page/)).not.toExist());
    scene(switcherScene, ...opened({ space: 'ops', memberships: { ops: 'owner' } }), expect(option(/Create a page/)).toExist());
  });

  test('SW-28 the theme action names the current mode, asks the shell to cycle it and closes', () => {
    scene(
      switcherScene,
      ...opened({}, { theme: 'dark' }),
      expect(option(/Toggle theme \(now: Dark\)/)).toExist(),
      click(option(/Toggle theme/)),
      ...closedWith(),
    );
  });

  test('SW-28 the theme action reports a CycleTheme out message', () => {
    const result = update(readyModel({}, { theme: 'light' }), Message.GotPalette({ message: { _tag: 'PickedItem', id: 'action:cycle-theme' } }));
    vitestExpect(result.outMessage).toEqual({ _tag: 'CycleTheme' });
  });

  test('SW-27 a create action starts one create at the space root, and a second pick while it runs starts none', () => {
    const first = update(readyModel({ memberships: { demo: 'editor' } }), Message.GotPalette({ message: { _tag: 'PickedItem', id: 'action:doc' } }));
    vitestExpect(requested(first.commands)).toEqual([command(CreatePage({ space: 'demo', kind: 'doc', locale: 'en' }))]);
    const second = update(first.model, Message.GotPalette({ message: { _tag: 'PickedItem', id: 'action:board' } }));
    vitestExpect(second.commands ?? []).toEqual([]);
    vitestExpect(update(first.model, Message.FailedCreate()).model.createPending).toBe(false);
  });

  test('SW-32 Help, New base, New task board and Save as base close the switcher and ask the root to open their dialog', () => {
    const outs = (id: string, flags: Partial<Model> = {}) =>
      update(
        readyModel({ memberships: { demo: 'editor' } }, { query: 'zebra', search: { _tag: 'Done', query: 'zebra', hits: [] }, ...flags }),
        Message.GotPalette({ message: { _tag: 'PickedItem', id } }),
      ).outMessage;

    vitestExpect(outs('action:help')).toEqual({ _tag: 'OpenOverlay', overlay: 'help', query: '' });
    vitestExpect(outs('action:new-base')).toEqual({ _tag: 'OpenOverlay', overlay: 'newBase', query: '' });
    vitestExpect(outs('action:new-task-board')).toEqual({ _tag: 'OpenOverlay', overlay: 'taskBoard', query: '' });
    vitestExpect(outs('save-base')).toEqual({ _tag: 'OpenOverlay', overlay: 'saveBase', query: 'zebra' });
  });
});

describe('analytics, operators and roles of the list', () => {
  test('SW-30 closing sends one search event with only has_results, and none if no search finished', () => {
    const finishedEmpty = readyModel({}, { query: 'secret words', lastHadResults: false });
    const closed = update(finishedEmpty, Message.GotPalette({ message: { _tag: 'PickedItem', id: 'recent:ops:r9' } }));
    vitestExpect(requested(closed.commands).filter((item) => item.name === 'SwitcherTrackSearch')).toEqual([command(TrackSearch({ hasResults: false }))]);
    vitestExpect(JSON.stringify(requested(closed.commands).filter((item) => item.name === 'SwitcherTrackSearch')[0]?.args)).toBe('{"hasResults":false}');
    const unsearched = update(readyModel(), Message.GotPalette({ message: { _tag: 'PickedItem', id: 'recent:ops:r9' } }));
    vitestExpect((unsearched.commands ?? []).filter((command) => command.name === 'SwitcherTrackSearch')).toEqual([]);
  });

  test('SW-31 operators show while the box is empty or holds a colon, and a click inserts one and sets the caret', () => {
    scene(
      switcherScene,
      ...opened(),
      expect(within(palette, role('button', { name: 'tag:' }))).toExist(),
      click(within(palette, role('button', { name: 'tag:' }))),
      Command.resolveAllExact(due(1), [search(1, 'tag:'), found(1, 'tag:')], caret(4)),
      expect(box).toHaveValue('tag:'),
      expect(within(palette, role('button', { name: 'kind:' }))).toExist(),
      type(box, 'zebra'),
      Command.resolveAllExact(due(2), [search(2, 'zebra'), found(2, 'zebra')]),
      expect(within(palette, role('button', { name: 'kind:' }))).not.toExist(),
    );
  });

  test('SW-31 the phrase operator puts the caret inside the quotes, after what is typed', () => {
    scene(
      switcherScene,
      ...opened(),
      type(box, 'run:'),
      Command.resolveAllExact(due(1), [search(1, 'run:'), found(1, 'run:')]),
      click(within(palette, role('button', { name: '"phrase"' }))),
      Command.resolveAllExact(due(2), [search(2, 'run: ""'), found(2, 'run: ""')], caret(6)),
      expect(box).toHaveValue('run: ""'),
    );
  });

  test('SW-34 the list uses listbox and option, not menu and menuitem', () => {
    scene(
      switcherScene,
      ...opened(),
      expect(within(palette, role('listbox'))).toExist(),
      expectAll(all.role('option')).not.toHaveCount(0),
      expectAll(all.role('menu')).toHaveCount(0),
      expectAll(all.role('menuitem')).toHaveCount(0),
    );
  });

  test('SW-30 the tour action opens the Tours page and closes', () => {
    scene(switcherScene, ...opened(), click(option(/Tours/)), ...closedWith([Navigate({ url: '/s/demo/tours' }), Message.EffectFinished()]));
  });
});

// SW-27 as the Command runs it: the effect layer the root provides is replaced by recording stubs.
describe('SW-27 a created page opens and the switcher closes', () => {
  test('SW-27 the created page opens at its URL and the switcher closes', () => {
    scene(
      switcherScene,
      ...opened({ memberships: { demo: 'editor' } }),
      click(option(/Create a page/)),
      ...closedWith(
        [CreatePage({ space: 'demo', kind: 'doc', locale: 'en' }), Message.CreatedPage({ url: '/s/demo/p/new' })],
        [Navigate({ url: '/s/demo/p/new' }), Message.EffectFinished()],
      ),
    );
  });

  test('SW-27 after a create the switcher reports Closed once and can create again', () => {
    const picked = update(readyModel({ memberships: { demo: 'editor' } }), Message.GotPalette({ message: { _tag: 'PickedItem', id: 'action:doc' } }));
    vitestExpect(picked.model.createPending).toBe(true);
    const created = update(picked.model, Message.CreatedPage({ url: '/s/demo/p/new' }));
    vitestExpect(created.outMessage).toEqual({ _tag: 'Closed' });
    vitestExpect(created.model.createPending).toBe(false);
    vitestExpect(requested(created.commands).filter((item) => item.name === 'SwitcherNavigate')).toEqual([command(Navigate({ url: '/s/demo/p/new' }))]);
    const again = update(created.model, Message.GotPalette({ message: { _tag: 'PickedItem', id: 'action:board' } }));
    vitestExpect(requested(again.commands)).toEqual([command(CreatePage({ space: 'demo', kind: 'board', locale: 'en' }))]);
  });
});

describe('SW-27 creating a page', () => {
  const run = async (createPage: (input: { space: string; kind: string; locale: string }) => Effect.Effect<{ url: string; local: boolean }, unknown>) => {
    const toasts: ToastNotice[] = [];
    const navigations: string[] = [];
    const requests: unknown[] = [];

    const layers = Layer.mergeAll(
      Layer.succeed(
        SwitcherEffects,
        SwitcherEffects.of({
          createPage: (input) => {
            requests.push(input);

            return createPage(input);
          },
        }),
      ),
      Layer.succeed(
        TrashEffects,
        TrashEffects.of({
          toast: (notice) =>
            Effect.sync(() => {
              toasts.push(notice);
            }),
          invalidate: () => Effect.void,
        }),
      ),
      Layer.succeed(
        NavigationEffect,
        NavigationEffect.of({
          navigate: (url) =>
            Effect.sync(() => {
              navigations.push(url);
            }),
        }),
      ),
    );

    const message = await Effect.runPromise(CreatePage({ space: 'demo', kind: 'doc', locale: 'en' }).effect.pipe(Effect.provide(layers)));

    return { message, toasts, navigations, requests };
  };

  // The Command reports the new page's URL; the update closes the switcher and sends the navigation (tests below).
  test('SW-27 creates the page at the space root and reports its URL', async () => {
    const result = await run(() => Effect.succeed({ url: '/s/demo/p/new', local: false }));
    vitestExpect(result.requests).toEqual([{ space: 'demo', kind: 'doc', locale: 'en' }]);
    vitestExpect(result.message).toMatchObject({ _tag: 'CreatedPage', url: '/s/demo/p/new' });
    vitestExpect([result.navigations, result.toasts]).toEqual([[], []]);
  });

  test('SW-27 offline it creates the page on this device, says so, and reports its URL', async () => {
    const result = await run(() => Effect.succeed({ url: '/s/demo/p/local', local: true }));
    vitestExpect(result.message).toMatchObject({ _tag: 'CreatedPage', url: '/s/demo/p/local' });
    vitestExpect(result.toasts).toEqual([
      { text: 'Created on this device. It will reach the server when the connection is back.', tone: 'info', href: null, label: null },
    ]);
  });

  test('SW-27 an unsupported kind offline shows a toast and opens nothing', async () => {
    const result = await run(() => Effect.fail(new OfflineUnsupportedError('table')));
    vitestExpect([result.navigations, result.message._tag]).toEqual([[], 'FailedCreate']);
    vitestExpect(result.toasts).toEqual([{ text: 'Only pages and boards can be created without a connection.', tone: 'error', href: null, label: null }]);
  });

  test('SW-27 a failed create shows an error toast and opens nothing', async () => {
    const result = await run(() => Effect.fail(new Error('boom')));
    vitestExpect([result.navigations, result.message._tag, result.toasts.length, result.toasts[0]?.tone]).toEqual([[], 'FailedCreate', 1, 'error']);
  });
});
