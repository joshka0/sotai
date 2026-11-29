// Scene tests for the native quick switcher (SW-*, docs/foldkit/switcher-failures.md): opening, clearing and Escape.
import { beforeAll, describe, test } from 'vitest';
import i18next from 'i18next';
import { click, expect, expectIgnored, keydown, role, scene, type, within } from 'foldkit/scene';
import { Navigate, TrackSearch } from './command';
import { Message } from './message';
import { Command, box, closedWith, due, found, hit, opened, option, palette, search, selectedOptions, settlePalette, switcherScene, typeAndFind } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

describe('opening', () => {
  test('SW-02 on open nothing is highlighted and Enter picks nothing', () => {
    scene(switcherScene, ...opened(),
      selectedOptions().toHaveCount(0),
      expect(box).not.toHaveAttr('aria-activedescendant'),
      keydown(box, 'Enter'), expectIgnored(),
      Command.expectNone(), expect(within(palette, role('option', { name: /Ops runbooks/ }))).toExist());
  });

  test('SW-04 the first hit is highlighted when results arrive, so Enter right after typing opens the top hit', () => {
    const top = hit({ id: 'top', title: 'Zebra notes', space: 'ops' });
    scene(switcherScene, ...opened(),
      ...typeAndFind('zebra', [top, hit({ id: 'second', title: 'Zebra plan' })]),
      selectedOptions().toHaveCount(1), expect(option(/^Zebra notes.*Operations Handbook/)).toHaveAttr('aria-selected', 'true'),
      keydown(box, 'Enter'),
      ...closedWith([TrackSearch({ hasResults: true }), Message.EffectFinished()], [Navigate({ url: '/s/ops/p/top' }), Message.EffectFinished()]));
  });

  test('SW-04 a recent page that matches the typed word does not take the highlight from the top hit', () => {
    // The recents hold "Old runbook"; typing "runbook" keeps it in the list, above the results.
    const top = hit({ id: 'top', title: 'Runbook', space: 'ops' });
    scene(switcherScene, ...opened(),
      ...typeAndFind('runbook', [top]),
      selectedOptions().toHaveCount(1), expect(option(/^Runbook.*Operations Handbook/)).toHaveAttr('aria-selected', 'true'),
      keydown(box, 'Enter'),
      ...closedWith([TrackSearch({ hasResults: true }), Message.EffectFinished()], [Navigate({ url: '/s/ops/p/top' }), Message.EffectFinished()]));
  });
});

describe('clearing', () => {
  test('SW-06 the clear button shows only while the box has text, and empties the box', () => {
    scene(switcherScene, ...opened(),
      expect(within(palette, role('button', { name: 'Clear search' }))).not.toExist(),
      type(box, 'run'), Command.resolveAllExact(due(1), [search(1, 'run'), found(1, 'run')]),
      expect(within(palette, role('button', { name: 'Clear search' }))).toExist(),
      click(within(palette, role('button', { name: 'Clear search' }))), settlePalette(),
      expect(box).toHaveValue(''), expect(within(palette, role('button', { name: 'Clear search' }))).not.toExist());
  });

  test('SW-05 Escape with text clears the text and keeps the switcher open', () => {
    scene(switcherScene, ...opened(),
      type(box, 'run'), Command.resolveAllExact(due(1), [search(1, 'run'), found(1, 'run')]),
      keydown(box, 'Escape'), settlePalette(),
      expect(box).toHaveValue(''), expect(palette).toExist(), Command.expectNone());
  });
});

