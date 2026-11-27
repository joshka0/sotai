// @vitest-environment jsdom
import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { click, Command, expect, given, role, scene, selector, Subscription, text } from 'foldkit/scene';
import type { HtmlBuilder } from 'foldkit/html';
import { RequestAccess } from './command';
import { Message } from './message';
import type { Model } from './model';
import { init, update } from './update';
import { view } from './view';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'app')(key, values));

const noAccessScene = { update, view: (model: Model, h: HtmlBuilder<Message>) => view(model, { t }, h) };

const screen = (flags: Parameters<typeof init>[0]): Model => init(flags).model;

const requestButton = role('button', { name: 'Request access' });

const spaceText = 'You don’t have access to the space “secret”.'.replace('’', "'");

const restricted = 'This page is restricted to specific people. Ask the page owner or a space admin to add you.';

const generic = "You don't have access to this page.";

test('SC-10 a viewer with no role in the space sees the space named and can request access', () => {
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    expect(role('heading', { level: 1, name: 'No access' })).toExist(),
    expect(text(spaceText)).toExist(), expect(requestButton).toBeEnabled(),
    expect(text('404')).not.toExist(),
  );
});

test('SC-10 a 403 on a page in a space the viewer has no role in still offers the space request', () => {
  scene(noAccessScene, given(screen({ space: 'secret', page: true, membership: 'NotMember' })),
    expect(text(spaceText)).toExist(), expect(requestButton).toExist(),
  );
});

test('SC-11 a member who met a 403 on one page sees the restricted-page text and no request button', () => {
  scene(noAccessScene, given(screen({ space: 'docs', page: true, membership: 'Member' })),
    expect(text(restricted)).toExist(), expect(requestButton).not.toExist(),
    expect(role('link', { name: 'Go home' })).toHaveAttr('href', '/'),
  );
});

test.each<[string, Parameters<typeof init>[0]]>([
  ['a member with no page', { space: 'docs', page: false, membership: 'Member' }],
  ['no space and a page', { space: null, page: true, membership: 'NotMember' }],
  ['no space and no page', { space: null, page: false, membership: 'NotMember' }],
  ['no space and a member', { space: null, page: false, membership: 'Member' }],
])('SC-12 %s shows the generic text and no request button', (_name, flags) => {
  scene(noAccessScene, given(screen(flags)),
    expect(text(generic)).toExist(), expect(text(restricted)).not.toExist(), expect(requestButton).not.toExist(),
  );
});

test('SC-13 while memberships load there is no request button, and a member never gets one', () => {
  scene(noAccessScene, given(screen({ space: 'docs', page: false, membership: 'Loading' })),
    expect(requestButton).not.toExist(),
    Subscription.emit(Message.ChangedMembership({ membership: 'Member' })),
    expect(requestButton).not.toExist(), expect(text(generic)).toExist(), Command.expectNone(),
  );
});

test('SC-13 the request button appears once the memberships show no role', () => {
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'Loading' })),
    expect(requestButton).not.toExist(),
    Subscription.emit(Message.ChangedMembership({ membership: 'NotMember' })),
    expect(requestButton).toExist(),
  );
});

test('SC-14 the screen has one h1 and hides its icon from assistive technology', () => {
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    expect(role('heading', { level: 1 })).toExist(),
    expect(selector('svg')).toHaveAttr('aria-hidden', 'true'),
  );
});

test('SC-15 a second press while the request is pending sends nothing; the button shows it is busy', () => {
  const send = RequestAccess({ space: 'secret' });
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    click(requestButton), Command.expectExact(send),
    expect(role('button', { name: 'Sending…' })).toBeDisabled(),
    Command.expectExact(send),
    Command.resolveAllExact([send, Message.Requested()]), Command.expectNone(),
    expect(text('Request sent — the space administrators will see it.')).toExist(), expect(requestButton).not.toExist(),
  );
});

test('SC-15 a refused request shows its error and lets the viewer try again', () => {
  const send = RequestAccess({ space: 'secret' });
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    click(requestButton),
    Command.resolveAllExact([send, Message.FailedRequest({ failure: { status: 429, message: 'too many attempts' } })]),
    expect(text('Too many attempts. Try again in a minute.')).toExist(),
    expect(requestButton).toBeEnabled(),
    click(requestButton), Command.expectExact(send), Command.resolveAllExact([send, Message.Requested()]),
  );
});

test('SC-15 a 409 answer tells the viewer to reload instead of showing a failure', () => {
  const send = RequestAccess({ space: 'secret' });
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    click(requestButton), Command.resolveAllExact([send, Message.AlreadyHasAccess()]),
    expect(text('You already have access to this space — try reloading the page.')).toExist(),
    expect(requestButton).not.toExist(),
  );
});

test('SC-16 the 403 screen never shows the 404 screen text', () => {
  scene(noAccessScene, given(screen({ space: 'secret', page: false, membership: 'NotMember' })),
    expect(text('404')).not.toExist(), expect(text("This page doesn't exist.")).not.toExist(),
  );
});
