// @vitest-environment jsdom
import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { click, Command, expect, given, role, scene, text } from 'foldkit/scene';
import type { HtmlBuilder } from 'foldkit/html';
import { SendAnswer } from './command';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { view } from './view';
import { loadLanguage } from '../../../i18n/load';

beforeAll(async () => { await i18next.changeLanguage('en'); await loadLanguage('de'); });

const user = { name: 'Casey Rivera', email: 'casey@example.com' };

const consentScene = (locale = 'en') => ({
  update,
  view: (model: Model, h: HtmlBuilder<Message>) => view(model, { t: (key, values) => String(i18next.getFixedT(locale, 'app')(key, values)), user }, h),
});

const ready = (overrides: { name?: string; scopes?: string[]; answer?: Model['answer'] } = {}): Model => ({
  client: { _tag: 'Ready', clientId: 'mcp-client-7f3a', name: overrides.name ?? 'Claude Desktop', scopes: overrides.scopes ?? ['read', 'write'] },
  answer: overrides.answer ?? { _tag: 'Idle' },
});

const allow = role('button', { name: 'Allow' });

const deny = role('button', { name: 'Deny' });

const invalid = 'This authorization link is not valid. Start the connection again from the app.';

test('SC-40 an invalid request shows the invalid text and offers no answer', () => {
  scene(consentScene(), given<Model>({ client: { _tag: 'Invalid' }, answer: { _tag: 'Idle' } }),
    expect(text(invalid)).toExist(), expect(allow).not.toExist(), expect(deny).not.toExist(), Command.expectNone(),
  );
});

test('SC-41 a failed client read shows its error text and offers no Allow', () => {
  const failed: Model = { client: { _tag: 'Failed', failure: { status: 429, message: 'too many attempts' } }, answer: { _tag: 'Idle' } };
  scene(consentScene(), given(failed),
    expect(text('Too many attempts. Try again in a minute.')).toExist(), expect(allow).not.toExist(), expect(deny).not.toExist(),
  );
});

test('SC-41 a client read that fails with no status falls back to the invalid text', () => {
  scene(consentScene(), given<Model>({ client: { _tag: 'Failed', failure: { status: null, message: '' } }, answer: { _tag: 'Idle' } }),
    expect(text(invalid)).toExist(), expect(allow).not.toExist(),
  );
});

test('SC-42 a blank client name shows the client id in the heading', () => {
  scene(consentScene(), given(ready({ name: '' })),
    expect(role('heading', { level: 1, name: /^mcp-client-7f3a wants to use your / })).toExist(),
  );
});

test('SC-42 a named client shows its name, and the session user is named', () => {
  scene(consentScene(), given(ready()),
    expect(role('heading', { level: 1, name: /^Claude Desktop wants to use your / })).toExist(),
    expect(text('Signed in as Casey Rivera (casey@example.com).')).toExist(),
  );
});

test('SC-42 a known scope shows its label and an unknown scope shows as it is', () => {
  scene(consentScene(), given(ready({ scopes: ['read', 'files:everything', 'offline_access'] })),
    expect(role('listitem', { name: 'Read the pages you can read' })).toExist(),
    expect(role('listitem', { name: 'files:everything' })).toExist(),
    expect(role('listitem', { name: 'Stay connected until you disconnect it' })).toExist(),
    expect(text('read')).not.toExist(),
  );
});

test('SC-42 a scope listed twice does not break the list', () => {
  scene(consentScene(), given(ready({ scopes: ['read', 'read'] })),
    expect(role('listitem', { name: 'Read the pages you can read' })).toExist(),
  );
});

test('SC-43 an empty scope list shows no list item', () => {
  scene(consentScene(), given(ready({ scopes: [] })),
    expect(role('listitem')).not.toExist(), expect(allow).toBeEnabled(),
  );
});

test.each([['Allow', true], ['Deny', false]] as const)('SC-44 %s sends the answer, then both buttons stay off', (name, accept) => {
  const send = SendAnswer({ accept });
  scene(consentScene(), given(ready()),
    click(role('button', { name })), Command.expectExact(send),
    expect(allow).toBeDisabled(), expect(deny).toBeDisabled(),
    Command.resolveAllExact([send, Message.Answered()]),
    expect(allow).toBeDisabled(), expect(deny).toBeDisabled(), expect(role('alert')).not.toExist(), Command.expectNone(),
  );
});

test('SC-45 no second answer is sent while one is pending or after one succeeded', () => {
  const pending = update(ready(), Message.Answer({ accept: true }));
  expectValue(pending.commands).toHaveLength(1);

  for (const again of [true, false]) {
    const second = update(pending.model, Message.Answer({ accept: again }));
    expectValue(second.commands ?? []).toHaveLength(0);
    expectValue(second.model).toEqual(pending.model);
  }

  const answered = update(pending.model, Message.Answered());

  for (const again of [true, false]) expectValue(update(answered.model, Message.Answer({ accept: again })).commands ?? []).toHaveLength(0);
});

test('SC-45 an answer cannot be sent before the client is known', () => {
  for (const client of [{ _tag: 'Loading' }, { _tag: 'Invalid' }] as const) {
    expectValue(update({ client, answer: { _tag: 'Idle' } }, Message.Answer({ accept: true })).commands ?? []).toHaveLength(0);
  }
});

test('SC-46 a failed answer shows an alert with the error text and turns both buttons on again', () => {
  const send = SendAnswer({ accept: true });
  scene(consentScene(), given(ready()),
    click(allow), Command.resolveAllExact([send, Message.FailedAnswer({ failure: { status: 429, message: 'too many attempts' } })]),
    expect(role('alert')).toHaveText('Too many attempts. Try again in a minute.'),
    expect(allow).toBeEnabled(), expect(deny).toBeEnabled(),
    click(deny), Command.expectExact(SendAnswer({ accept: false })), Command.resolveAllExact([SendAnswer({ accept: false }), Message.Answered()]),
    expect(role('alert')).not.toExist(),
  );
});

test('SC-46 a failed answer with no status shows the generic failure text', () => {
  scene(consentScene(), given(ready({ answer: { _tag: 'Failed', failure: { status: null, message: '' } } })),
    expect(role('alert')).toHaveText('Could not save your answer'),
  );
});

test('SC-91 the consent text follows a language change without a reload', () => {
  const german = String(i18next.getFixedT('de', 'app')('oauth.consent.allow'));
  expectValue(german).not.toBe('Allow');
  scene(consentScene('de'), given(ready()), expect(role('button', { name: german })).toBeEnabled(), expect(allow).not.toExist());
});
