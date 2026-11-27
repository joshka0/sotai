import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import { all, change, click, Command, expect, expectAll, given, inside, label, role, scene, Subscription, testId, text } from 'foldkit/scene';
import { LoadList, Navigate } from './command';
import { Message } from './message';
import { init } from './update';
import { filters, folder, kindFilter, spaceFilter, makeTrashListFixture, plan, readyTrashModel, resolveTrashList, restricted, trashScene } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

test('TR-10 lists the legacy item fields, dates, child count and unknown deleter', () => {
  scene(trashScene, given(readyTrashModel()),
    expect(role('heading', { name: 'Trash', level: 1 })).toExist(),
    expectAll(all.role('row')).toHaveCount(3),
    inside(role('row', { name: /Work plan/ }),
      expect(role('cell', { name: 'Page' })).toExist(),
      expect(text('eng/notes/plan.md')).toExist(), expect(text('Casey')).toExist(),
      expect(text(new Date(plan.deletedAt).toLocaleString('en-GB'))).toExist()),
    inside(role('row', { name: /Documentation/ }),
      expect(role('cell', { name: 'Folder' })).toExist(),
      expect(text('wiki/docs')).toExist(), expect(text('unknown')).toExist(), expect(text('+3 pages')).toExist()),
    Command.expectNone(),
  );
});

test('TR-02 restricted rows never render source title or path', () => {
  scene(trashScene, given(readyTrashModel({ list: { _tag: 'Ready', data: makeTrashListFixture({ items: [restricted], total: 1 }), refreshing: false, failed: false } })),
    expect(role('row', { name: /Restricted page/ })).toExist(),
    expect(text('Hidden source title')).not.toExist(), expect(text('eng/private/secret.md')).not.toExist(),
    expectAll(all.role('link')).toHaveCount(1), Command.expectNone(),
  );
});

test('TR-03 loading, failure and empty states remain distinct', () => {
  scene(trashScene, given(init({ subject: 'owner', locale: 'en', isAdmin: false, search: '', dialogId: 'loading-dialog' }).model),
    expect(text('Loading…')).toExist(), expect(testId('empty-state')).not.toExist(), Command.expectNone());
  scene(trashScene, given(readyTrashModel({ list: { _tag: 'Failed' } })),
    expect(text('Failed to load the trash.')).toExist(), expect(testId('empty-state')).not.toExist(), Command.expectNone());
  scene(trashScene, given(readyTrashModel({ list: { _tag: 'Ready', data: makeTrashListFixture({ items: [], total: 0 }), refreshing: false, failed: false } })),
    expect(testId('empty-state')).toHaveText('Deleted pages appear here until you restore or remove them.'),
    expect(role('button', { name: /^\s*Empty trash\s*$/ })).toBeDisabled(), expect(role('table')).not.toExist(), Command.expectNone());
});

test.each([
  ['kind', 'Type', 'folder'], ['from', 'From', '2026-08-20'], ['to', 'To', '2026-08-21'],
] as const)('TR-07 changing %s resets the offset and clears old rows while loading', (filter, name, value) => {
  const nextFilters = { ...filters, [filter]: value };
  scene(trashScene, given(readyTrashModel({ filters: { ...filters, offset: 100 } })),
    change(filter === 'kind' ? kindFilter : label(name), value), expect(text('Work plan')).not.toExist(), expect(text('Loading…')).toExist(),
    Command.expectExact(LoadList({ filters: nextFilters, generation: 2 })),
    resolveTrashList(makeTrashListFixture({ items: [folder], total: 1 }), nextFilters),
    expect(text('Documentation')).toExist(), expect(text('Work plan')).not.toExist(), Command.expectNone(),
  );
});

test('TR-07 changing space preserves unrelated URL parameters and uses all response space options', () => {
  scene(trashScene, given(readyTrashModel({ search: '?keep=1', filters: { ...filters, offset: 100 } })),
    inside(spaceFilter, expect(role('option', { name: 'elsewhere' })).toExist()),
    change(spaceFilter, 'eng'),
    Command.expectExact(LoadList({ filters: { ...filters, space: 'eng' }, generation: 2 }), Navigate({ url: '/trash?keep=1&space=eng' })),
    Command.resolveAllExact(
      [LoadList({ filters: { ...filters, space: 'eng' }, generation: 2 }), Message.LoadedList({ generation: 2, data: makeTrashListFixture({ items: [plan], total: 1 }) })],
      [Navigate({ url: '/trash?keep=1&space=eng' }), Message.NavigationSent()]),
    inside(spaceFilter, expect(role('option', { name: 'elsewhere' })).toExist()),
    Command.expectNone(), change(spaceFilter, ''),
    Command.resolveAllExact(
      [LoadList({ filters, generation: 3 }), Message.LoadedList({ generation: 3, data: makeTrashListFixture() })],
      [Navigate({ url: '/trash?keep=1' }), Message.NavigationSent()]), Command.expectNone(),
  );
});

test('TR-09 pagination uses exact offsets and disables the correct boundaries', () => {
  scene(trashScene, given(readyTrashModel({ list: { _tag: 'Ready', data: makeTrashListFixture({ total: 101 }), refreshing: false, failed: false } })),
    expect(text('1–100 of 101')).toExist(), expect(role('button', { name: /^\s*Back\s*$/ })).toBeDisabled(),
    click(role('button', { name: /^\s*Next\s*$/ })),
    resolveTrashList(makeTrashListFixture({ items: [folder], total: 101 }), { ...filters, offset: 100 }),
    expect(text('101–101 of 101')).toExist(), expect(role('button', { name: /^\s*Next\s*$/ })).toBeDisabled(),
    expect(role('button', { name: /^\s*Back\s*$/ })).toBeEnabled(), Command.expectNone(),
    click(role('button', { name: /^\s*Back\s*$/ })), resolveTrashList(makeTrashListFixture({ total: 101 }), filters, 3),
    expect(text('1–100 of 101')).toExist(), Command.expectNone(),
  );
});

test('TR-09 an empty final page never shows an inverted range after concurrent deletion', () => {
  scene(trashScene, given(readyTrashModel({ filters: { ...filters, offset: 100 }, list: { _tag: 'Ready', data: makeTrashListFixture({ items: [], total: 80 }), refreshing: false, failed: false } })),
    expect(testId('empty-state')).toExist(), expect(text('101–80 of 80')).not.toExist(),
    expect(role('button', { name: /^\s*Back\s*$/ })).toBeEnabled(), expect(role('button', { name: /^\s*Next\s*$/ })).toBeDisabled(), Command.expectNone(),
  );
});

test('TR-06 focus refresh keeps the filters and offset', () => {
  const chosen = { ...filters, space: 'eng', kind: 'doc', from: '2026-08-01', to: '2026-08-31', offset: 100 };
  scene(trashScene, given(readyTrashModel({ filters: chosen })),
    Subscription.emit(Message.Focused()), expect(text('Work plan')).toExist(),
    Command.expectExact(LoadList({ filters: chosen, generation: 2 })),
    resolveTrashList(makeTrashListFixture(), chosen), Command.expectNone(),
  );
});

test('TR-12 the back link emits navigation to home', () => {
  scene(trashScene, given(readyTrashModel()), expect(role('link', { name: /^\s*Back\s*$/ })).toHaveAttr('href', '/'),
    click(role('link', { name: /^\s*Back\s*$/ })), Command.expectExact(Navigate({ url: '/' })),
    Command.resolveAllExact([Navigate({ url: '/' }), Message.NavigationSent()]), Command.expectNone(),
  );
});
