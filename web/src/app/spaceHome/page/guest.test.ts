// @vitest-environment jsdom
// Guest view (ADR 0038, guest UX B1 and B5): the space home tells a guest what was shared with them, and a member nothing.
import i18next from 'i18next';
import { type HtmlBuilder } from 'foldkit/html';
import { expect as sceneExpect, given, role, scene, selector } from 'foldkit/scene';
import { beforeAll, describe, it } from 'vitest';
import '../../i18n/register';
import { guestNotice } from './guestView';
import { Message } from './message';
import { type Model, type Role } from './model';
import { init, update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'app')(key, values));

const homeScene = { update: (model: Model, message: Message) => update(model, message), view: (model: Model, h: HtmlBuilder<Message>) => guestNotice(h, { t, locale: 'en', now: 0 }, model) ?? h.div([], []) };

const entries = [
  { id: 'f-shared', kind: 'folder', path: 'team/shared', title: 'Shared', role: 'editor', canCreate: true },
  { id: 'p-notes', kind: 'page', path: 'notes.md', title: 'Notes', role: 'commenter', canCreate: false },
] as const;

const home = (role: Role | null): Model =>
  update(init({ space: 'one', locale: 'en', role, dialogId: 'd' }).model, Message.GotMyAccess({ entries: { _tag: 'Ready', value: [...entries] } })).model;

describe('the guest notice on space home', () => {
  it('names each shared entry with what the guest can do there', () => {
    scene(homeScene, given(home('guest')),
      sceneExpect(role('heading', { name: 'Shared with you' })).toExist(),
      sceneExpect(role('link', { name: 'Shared' })).toHaveAttr('href', '/s/one/d/team/shared'),
      sceneExpect(role('link', { name: 'Notes' })).toHaveAttr('href', '/s/one/p/p-notes'),
      sceneExpect(selector('[data-guest-entry="f-shared"] [data-guest-role]')).toHaveText('Edit'),
      sceneExpect(selector('[data-guest-entry="p-notes"] [data-guest-role]')).toHaveText('Comment'));
  });

  it('is not shown to a member', () => {
    scene(homeScene, given(home('viewer')), sceneExpect(selector('[data-guest-notice]')).toBeAbsent());
  });
});
