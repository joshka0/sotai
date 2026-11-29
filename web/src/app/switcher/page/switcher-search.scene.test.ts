// Scene tests for the native quick switcher (SW-*, docs/foldkit/switcher-failures.md): search, scope, saved searches and recents.
import { beforeAll, describe, expect as vitestExpect, test } from 'vitest';
import i18next from 'i18next';
import { all, click, expect, expectAll, role, scene, type, within } from 'foldkit/scene';
import { Navigate, TrackSearch } from './command';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { loadLanguage } from '../../../i18n/load';
import { Command, SAVED, box, caret, chip, closedWith, command, due, found, hit, opened, option, palette, readyModel, requested, search, selectedOptions, switcherScene, typeAndFind } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

describe('search', () => {
  const typed = (model: Model, query: string): Model => update(model, Message.GotPalette({ message: { _tag: 'ChangedQuery', query } })).model;

  test('SW-07 a stale answer never replaces a newer one', () => {
    const first = typed(readyModel(), 'a');
    const second = typed(first, 'ab');
    const late = update(second, found(1, 'a', hit({ id: 'stale', title: 'Stale hit' }))).model;
    vitestExpect(late.search).toEqual({ _tag: 'Running' });
    const fresh = update(late, found(2, 'ab', hit({ id: 'fresh', title: 'Fresh hit' }))).model;
    vitestExpect(fresh.search).toMatchObject({ _tag: 'Done', query: 'ab', hits: [{ id: 'fresh' }] });
    const again = update(fresh, found(1, 'a', hit({ id: 'stale' }))).model;
    vitestExpect(again.search).toMatchObject({ _tag: 'Done', query: 'ab', hits: [{ id: 'fresh' }] });
  });

  test('SW-07 a debounce that ends for an older query starts no search', () => {
    const first = typed(readyModel(), 'a');
    const second = typed(first, 'ab');
    vitestExpect(requested(update(second, Message.SearchDue({ version: 1 })).commands)).toEqual([]);
    vitestExpect(requested(update(second, Message.SearchDue({ version: 2 })).commands)).toEqual([command(search(2, 'ab'))]);
    const emptied = typed(second, '');
    vitestExpect(requested(update(emptied, Message.SearchDue({ version: 3 })).commands)).toEqual([]);
  });

  test('SW-07 an answer that arrives after the box was emptied shows nothing', () => {
    const emptied = typed(typed(readyModel(), 'run'), '');
    vitestExpect(update(emptied, found(1, 'run', hit())).model.search).toEqual({ _tag: 'Idle' });
  });

  test('SW-08 emptying the box removes the hits at once and starts no search', () => {
    scene(switcherScene, ...opened(),
      ...typeAndFind('zebra', [hit({ title: 'Zebra notes' })]),
      expect(option(/^Zebra notes/)).toExist(),
      type(box, ''), expect(option(/^Zebra notes/)).not.toExist(),
      expect(within(palette, role('group', { name: 'Search results' }))).not.toExist(),
      Command.expectNone());
  });

  test('SW-09 each hit names its space by name, and falls back to the slug, never blank or undefined', () => {
    const hits = [hit({ id: 'h1', title: 'Runbook', space: 'demo' }), hit({ id: 'h2', title: 'Runbook', space: 'ops', snippet: 'How we page' }),
      hit({ id: 'h3', title: 'Shared FAQ', space: 'shared-one', snippet: 'Questions' })];

    scene(switcherScene, ...opened(),
      ...typeAndFind('zzz', hits),
      expect(option(/^Runbook.*Demo Wiki/)).toExist(), expect(option(/^Runbook.*Operations Handbook/)).toExist(),
      expect(option(/^Shared FAQ.*shared-one/)).toExist(),
      expect(option(/undefined|null/)).not.toExist(),
      expect(option(/^Runbook.*Operations Handbook/)).not.toContainText('ops'));
  });

  test('SW-10 a hit opens its page in its own space and closes the switcher', () => {
    scene(switcherScene, ...opened(),
      ...typeAndFind('zzz', [hit({ id: 'h2', title: 'Runbook', space: 'ops' })]),
      click(option(/^Runbook.*Operations Handbook/)),
      ...closedWith([TrackSearch({ hasResults: true }), Message.EffectFinished()], [Navigate({ url: '/s/ops/p/h2' }), Message.EffectFinished()]));
  });

  test('SW-10 a recent page of another space opens in its own space and closes the switcher', () => {
    scene(switcherScene, ...opened(),
      click(option(/Old runbook/)),
      ...closedWith([Navigate({ url: '/s/ops/p/r9' }), Message.EffectFinished()]));
  });

  test('SW-12 a hit shows its snippet and up to three tags, then +N', () => {
    scene(switcherScene, ...opened(),
      ...typeAndFind('zzz', [hit({ id: 'tagged', title: 'Tagged page', snippet: 'About tags', tags: ['a', 'b', 'c', 'd', 'e'] }),
        hit({ id: 'few', title: 'Few tags', snippet: 'Two only', tags: ['x', 'y'] })]),
      expect(option(/^Tagged page/)).toContainText('About tags'),
      expect(option(/^Tagged page/)).toContainText('#a'), expect(option(/^Tagged page/)).toContainText('#c'),
      expect(option(/^Tagged page/)).not.toContainText('#d'), expect(option(/^Tagged page/)).toContainText('+2'),
      expect(option(/^Few tags/)).toContainText('#y'), expect(option(/^Few tags/)).not.toContainText('+'));
  });

  test('SW-13 a query that finds nothing shows exactly one empty state, and Enter after it opens Save this search', () => {
    scene(switcherScene, ...opened(),
      ...typeAndFind('zzz', []),
      expectAll(all.testId('empty-state')).toHaveCount(1),
      selectedOptions().toHaveCount(1), expect(option(/Save this search/)).toHaveAttr('aria-selected', 'true'));
  });

  test('SW-14 a failed search shows no stale hits', () => {
    // A failed request resolves as an empty answer: the old hits are gone and the empty state shows.
    scene(switcherScene, ...opened(),
      ...typeAndFind('zebra', [hit({ title: 'Zebra notes' })]),
      type(box, 'zebra2'), Command.resolveAllExact(due(2), [search(2, 'zebra2'), found(2, 'zebra2')]),
      expect(option(/^Zebra notes/)).not.toExist(), expectAll(all.testId('empty-state')).toHaveCount(1));
  });
});

/** What a list of Commands asks for: names and arguments (the effects themselves are not comparable). */
describe('scope', () => {
  test('SW-15 with a current space the chip offers Only <space> by name, unpressed, and the search stays on every space', () => {
    scene(switcherScene, ...opened(),
      expect(chip('Only Demo Wiki')).toHaveAttr('aria-pressed', 'false'),
      expect(chip('Search in all spaces')).not.toExist(),
      ...typeAndFind('zebra', []));
  });

  test('SW-16 pressing Only scopes the next search to that space, the chip names it, and pressing the chip returns to every space', () => {
    scene(switcherScene, ...opened(),
      ...typeAndFind('zebra', [hit({ title: 'Zebra notes' })]),
      click(chip('Only Demo Wiki')), Command.resolveAllExact(due(2), [search(2, 'zebra', 'demo'), found(2, 'zebra')]),
      expect(chip('Search in all spaces')).toContainText('Demo Wiki'), expect(chip(/^Only\b/)).not.toExist(), expect(box).toHaveValue('zebra'),
      click(chip('Search in all spaces')), Command.resolveAllExact(due(3), [search(3, 'zebra', ''), found(3, 'zebra')]),
      expect(chip('Search in all spaces')).not.toExist(), expect(chip('Only Demo Wiki')).toExist(), expect(box).toHaveValue('zebra'));
  });

  test('SW-17 with no current space there is no chip', () => {
    scene(switcherScene, ...opened({ space: '' }),
      expect(chip(/^Only\b/)).not.toExist(), expect(chip('Search in all spaces')).not.toExist());
  });

  test('SW-17 a space missing from the list is named by its slug', () => {
    scene(switcherScene, ...opened({ space: 'shared-one' }), expect(chip('Only shared-one')).toExist());
  });

  test('SW-17 the chip follows the language', async () => {
    await loadLanguage('de');
    await i18next.changeLanguage('de');
    const german = String(i18next.getFixedT('de', 'app')('search.saved.onlySpace', { space: 'Demo Wiki' }));
    vitestExpect(german).not.toBe('Only Demo Wiki');

    try { scene(switcherScene, ...opened({ locale: 'de' }), expect(chip(german)).toExist()); }
    finally { await i18next.changeLanguage('en'); }
  });
});

describe('saved searches and recents', () => {
  const ALL_DOCS = { id: 's2', name: 'All docs', query: 'kind:doc', space: null };

  test('SW-18 saved searches lead the list while the box is empty, and disappear when text is typed', () => {
    scene(switcherScene, ...opened(),
      expect(within(palette, role('group', { name: 'Saved searches' }))).toExist(),
      expect(option(/Ops runbooks/)).toExist(),
      type(box, 'zebra'), Command.resolveAllExact(due(1), [search(1, 'zebra'), found(1, 'zebra')]),
      expect(within(palette, role('group', { name: 'Saved searches' }))).not.toExist(), expect(option(/Ops runbooks/)).not.toExist());
  });

  test('SW-19 picking a saved search fills the box and runs it in its pinned space', () => {
    scene(switcherScene, ...opened(),
      click(option(/Ops runbooks/)), Command.resolveAllExact(due(1), [search(1, 'tag:runbook', 'ops'), found(1, 'tag:runbook')], caret(null)),
      expect(box).toHaveValue('tag:runbook'),
      expect(chip('Search in all spaces')).toContainText('Operations Handbook'), expect(chip(/^Only\b/)).not.toExist());
  });

  test('SW-19 picking a saved search without a pinned space runs it in every space', () => {
    scene(switcherScene, ...opened({}, { saved: [...SAVED, ALL_DOCS] }),
      click(option(/All docs/)), Command.resolveAllExact(due(1), [search(1, 'kind:doc', ''), found(1, 'kind:doc')], caret(null)),
      expect(box).toHaveValue('kind:doc'), expect(chip('Search in all spaces')).not.toExist(), expect(chip('Only Demo Wiki')).toExist());
  });

  test('SW-21 the delete button is in the Tab order and its name includes the saved search name', () => {
    scene(switcherScene, ...opened(),
      expect(within(option(/Ops runbooks/), role('button', { name: 'Delete saved search Ops runbooks' }))).toExist(),
      expect(within(option(/Ops runbooks/), role('button', { name: 'Delete saved search Ops runbooks' }))).not.toHaveAttr('tabindex', '-1'));
  });

  test('SW-25 text filters recents and actions with the fuzzy filter', () => {
    scene(switcherScene, ...opened(),
      expect(option(/Team roster/)).toExist(), expect(option(/Old runbook/)).toExist(), expect(option(/Create a page/)).toExist(),
      type(box, 'trs'), Command.resolveAllExact(due(1), [search(1, 'trs'), found(1, 'trs')]),
      expect(option(/Team roster/)).toExist(), expect(option(/Old runbook/)).not.toExist(),
      type(box, 'tour'), Command.resolveAllExact(due(2), [search(2, 'tour'), found(2, 'tour')]),
      expect(option(/Take the tour/)).toExist(), expect(option(/Create a page/)).not.toExist(), expect(option(/Team roster/)).not.toExist());
  });
});

