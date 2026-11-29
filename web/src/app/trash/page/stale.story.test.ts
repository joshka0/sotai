import { expect, test } from 'vitest';
import { Command, given, message, model, story } from 'foldkit/story';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { filters, makeTrashListFixture, readyTrashModel } from './acceptance.steps';

test('TR-04 stale list success, refusal and settings cannot change a newer generation', () => {
  const current = readyTrashModel({ filters: { ...filters, space: 'wiki', offset: 100 }, generation: 8, settingsGeneration: 3, retentionDays: 45, retentionInput: '90' });
  story(update, given(current),
    message(Message.LoadedList({ generation: 7, data: makeTrashListFixture({ items: [], total: 0 }) })),
    message(Message.FailedList({ generation: 7, denied: true })),
    message(Message.LoadedSettings({ generation: 2, retentionDays: 1 })),
    model((result: Model) => { expect(result).toEqual(current); }), Command.expectNone(),
  );
});
