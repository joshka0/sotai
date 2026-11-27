// @vitest-environment jsdom
import { beforeAll, expect as vitestExpect, test } from 'vitest';
import i18next from 'i18next';
import type { HtmlBuilder } from 'foldkit/html';
import { Command, expect, given, label, Mount, scene, selector, submit, tap, type } from 'foldkit/scene';
import '../../i18n/register';
import { Accept } from './command';
import { Message } from './message';
import { FocusName } from './mount';
import { type Model, type Visitor } from './model';
import { init, update } from './update';
import { view } from './view';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'app')(key, values));

const session = { generation: 1, phase: 'Guest' };

const guest: Visitor = { _tag: 'Guest', session };

const ready: Model = { ...init('tok123').model, invite: { _tag: 'Ready', invitedBy: 'Admin', email: null, spaces: [] } };

const draw = (model: Model, h: HtmlBuilder<Message>) => view(model, { t, visitor: guest }, h);

const focusName = () => Mount.resolveAll([FocusName(), Message.EffectFinished()]);

const sent = Accept({ token: 'tok123', name: 'Ann Lee', email: 'ann@example.com', username: 'ann.lee', session });

const SECRET = 'correct horse battery staple';

// IN-27: DevTools records the Model, every Message and every Command argument; the password must be in none of them.
test('IN-27 the typed password is in no Model, Message or Command argument on the way to the accept request', () => {
  const messages: Message[] = [];
  const models: Model[] = [];

  const recorded = {
    update: (model: Model, message: Message) => {
      messages.push(message);
      const result = update(model, message);
      models.push(result.model);

      return result;
    },
    view: draw,
  };

  scene(
    recorded,
    given(ready),
    focusName(),
    type(label('Name'), 'Ann Lee'),
    type(label('Username (@…)'), 'ann.lee'),
    type(label('Email'), 'ann@example.com'),
    type(label('Password (at least 8 characters)'), SECRET),
    submit(selector('form')),
    Command.expectExact(sent),
    Command.resolveAllExact([sent, Message.FailedAccept({ failure: { status: 409, message: 'x' } })]),
    tap(() => {
      vitestExpect(JSON.stringify(messages)).not.toContain('battery');
      vitestExpect(JSON.stringify(models)).not.toContain('battery');
    }),
    expect(label('Password (at least 8 characters)')).toExist(),
  );
});

// IN-28 and IN-30: the submit is the form's, so Enter in any field is the same press.
test('IN-30 a form that is not complete sends no Accept command', () => {
  scene(
    { update, view: draw },
    given(ready),
    focusName(),
    type(label('Name'), 'Ann Lee'),
    type(label('Email'), 'ann@example.com'),
    type(label('Password (at least 8 characters)'), SECRET),
    submit(selector('form')),
    Command.expectNone(),
  );
});
