// Regression (full gate on !130, SH-19/22): a shared query that another reader fetches again goes back to pending, and the
// steps block vanished until the second answer. A fact that has its answer keeps it while a later read is still loading.
import { Schema } from 'effect';
import { describe, expect, it } from 'vitest';
import { Remote } from '../../sidebar/page/schemas';
import { Message } from './message';
import { init, update } from './update';

const [countLoading, countFailed, countReady] = Remote(Schema.Number).members;

const [enabledLoading, , enabledReady] = Remote(Schema.Boolean).members;

const [peopleLoading, peopleFailed] = Remote(Schema.NullOr(Schema.Number)).members;

const start = () => init({ space: 'eng', locale: 'en', role: 'editor', dialogId: 'space-home-dialog' }).model;

describe('space home facts', () => {
  it('a failed conversation list stays failed while another reader asks again', () => {
    const failed = update(start(), Message.GotConversations({ count: countFailed.make({}) })).model;
    const again = update(failed, Message.GotConversations({ count: countLoading.make({}) })).model;

    expect(again.facts.conversations).toEqual(countFailed.make({}));
  });

  it('assistant settings and people keep their answer while a later read is loading', () => {
    let model = update(start(), Message.GotAssistant({ enabled: enabledReady.make({ value: true }) })).model;

    model = update(model, Message.GotPeople({ people: peopleFailed.make({}) })).model;
    model = update(model, Message.GotAssistant({ enabled: enabledLoading.make({}) })).model;
    model = update(model, Message.GotPeople({ people: peopleLoading.make({}) })).model;
    expect(model.facts.assistant).toEqual(enabledReady.make({ value: true }));
    expect(model.facts.people).toEqual(peopleFailed.make({}));
  });

  it('a new answer replaces the earlier one', () => {
    const failed = update(start(), Message.GotConversations({ count: countFailed.make({}) })).model;
    const ready = update(failed, Message.GotConversations({ count: countReady.make({ value: 2 }) })).model;

    expect(ready.facts.conversations).toEqual(countReady.make({ value: 2 }));
  });
});
