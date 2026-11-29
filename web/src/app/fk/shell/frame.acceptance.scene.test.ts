// @vitest-environment jsdom
import * as Dialog from '@foldkit/ui/dialog';
import { beforeAll, test, vi } from 'vitest';
import i18next from 'i18next';
import { all, blur, within, type as typeInput, click, Command, doubleClick, expect, expectAll, expectHandled, expectIgnored, given, keydown, Mount, role, scene, selector, Subscription, text, title } from 'foldkit/scene';
import { rootScene } from '../root/scene.steps';
import { rootAt, mountApplicationSlots } from '../root/acceptance.steps';
import { Publish, Retire } from '../root/commands';
import { Message as RootMessage } from '../root/message';
import { ObserveSession } from '../session/command';
import { Message as SessionMessage } from '../session/message';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { Message } from './model';
import { shellRoot, shellEvent, moveTo, people, mountShellRoot, shellSlot, routeMount } from './acceptance.steps';

// Scenes resolve native VNodes only. React context and editor ownership have
// browser cases; loading that unexecuted mount adds no evidence to this file.
vi.mock('../root/ReactIsland', () => ({ ReactIsland: () => null }));

beforeAll(async () => { await i18next.changeLanguage('en'); });

// The sidebar has textboxes of its own: the breadcrumb's rename field is the one in the header's breadcrumb.
const crumbBox = within(selector('header nav'), role('textbox'));

const settle = () => Command.resolveAll([Publish, RootMessage.EffectFinished()], [ObserveSession, SessionMessage.Observed()]);

for (const pathname of ['/s/eng', '/s/eng/p/current', '/s/eng/d/guides', '/s/eng/graph', '/s/eng/settings']) {
  test(`S3B-01/02 native frame has one header, sidebar and main on ${pathname}`, () => {
    scene(rootScene, given(shellRoot(pathname)), ...mountShellRoot(shellRoot(pathname)),
      expectAll(all.selector('[data-sotai-shell]')).toHaveCount(1), expectAll(all.selector('header')).toHaveCount(1),
      expectAll(all.selector('[data-sotai-sidebar]')).toHaveCount(1), expectAll(all.role('main')).toHaveCount(1),
      expectAll(all.role('button', { name: 'Search and jump to…' })).toHaveCount(1));
  });
}

for (const pathname of ['/public/eng', '/share/public-token', '/invite/invite-token', '/admin/access', '/trash', '/import/job', '/oauth/consent', '/missing']) {
  test(`S3B-03 native space frame stays absent on ${pathname}`, () => {
    scene(rootScene, given(rootAt(pathname)), mountApplicationSlots(), expect(selector('[data-sotai-shell]')).not.toExist(),
      expect(role('separator', { name: 'Resize the sidebar' })).not.toExist(), expect(role('button', { name: 'Search and jump to…' })).not.toExist());
  });
}

test('S3B-13/15/20 frame keeps one scroll owner and a stable properties target after the breadcrumb', () => {
  scene(rootScene, given(shellRoot()), ...mountShellRoot(shellRoot()), expect(selector('[data-sotai-shell]')).toHaveClass('overflow-hidden'),
    expect(selector('[data-sotai-main]')).toHaveClass('overflow-y-auto'), expect(selector('[data-sotai-main]')).toHaveClass('min-w-0'),
    expect(selector('header [data-header-properties-slot]')).toExist(),
    expectAll(all.selector('[data-header-properties-slot]')).toHaveCount(1),
    expect(selector('header nav')).toHaveClass('overflow-hidden'), expect(selector('header')).toHaveClass('z-30'));
});

test('S3B-23/24/25/28 collapse and phone drawer toggle together; backdrop closes only the drawer', () => {
  scene(rootScene, given(shellRoot()), ...mountShellRoot(shellRoot()), click(role('button', { name: 'Hide sidebar' })), settle(),
    expect(selector('[data-sotai-sidebar]')).toHaveClass('md:hidden'), expect(selector('[data-sotai-sidebar]')).toHaveClass('max-md:visible'),
    expect(selector('.bg-overlay')).toExist(), click(selector('.bg-overlay')), settle(),
    expect(selector('.bg-overlay')).not.toExist(), expect(selector('[data-sotai-sidebar]')).toHaveClass('md:hidden'),
    expect(selector('[data-sotai-sidebar]')).toHaveClass('max-md:invisible'),
    click(role('button', { name: 'Show sidebar' })), settle(), expect(selector('[data-sotai-sidebar]')).toHaveClass('md:flex'));
});

test('FD-03 a sidebar dialog opens while the sidebar is collapsed, and is drawn outside the hidden sidebar', () => {
  const dialog = { id: 'sidebar-dialog-2', focusSelector: '[autofocus]' };
  scene(rootScene, given(shellRoot()), ...mountShellRoot(shellRoot()), click(role('button', { name: 'Hide sidebar' })), settle(),
    expect(selector('[data-sotai-sidebar]')).toHaveClass('md:hidden'), expect(text('Editor commands')).not.toExist(),
    Subscription.emit(RootMessage.Sidebar({ generation: 1, lifetime: 2, message: SidebarMessage.OpenedHelp() })),
    Command.resolveAll([Dialog.ShowDialog(dialog), Dialog.Message.SucceededShowDialog()]), Mount.resolveAll([Dialog.AcquireResources(dialog), Dialog.Message.SucceededAcquireResources()]),
    expect(text('Editor commands')).toExist(), expect(selector('[data-sotai-sidebar] dialog')).not.toExist());
});

test('S3B-26 pathname navigation closes the drawer and clears the prior page header and people', () => {
  const base = shellRoot(); const initial = { ...base, shell: { ...base.shell, mobileOpen: true, presence: people, presenceOpen: true } };
  scene(rootScene, given(initial), ...mountShellRoot(initial), Subscription.emit(moveTo('/s/eng/p/next')),
    Command.resolveAll([Retire, RootMessage.EffectFinished()], [Publish, RootMessage.EffectFinished()], [ObserveSession, SessionMessage.Observed()]),
    Mount.expectEnded(routeMount('ShellPresencePanel', initial)),
    expect(selector('.bg-overlay')).not.toExist(), expect(text('Current work plan')).not.toExist(), expect(text('Robin')).not.toExist());
});

test('S3B-07/22/27 query and hash changes keep the drawer and current metadata', () => {
  const base = shellRoot(); const initial = { ...base, shell: { ...base.shell, mobileOpen: true } };
  scene(rootScene, given(initial), ...mountShellRoot(initial), Subscription.emit(moveTo('/s/eng/p/current', '?row=selected', '#details')), settle(),
    expect(selector('.bg-overlay')).toExist(), expect(role('button', { name: 'Current work plan' })).toExist(),
    expect(role('button', { name: 'Published guides' })).toExist());
});

test.each([['ArrowRight', 316], ['ArrowLeft', 284], ['Home', 220], ['End', 520], ['Tab', 300], ['x', 300]] as const)(
  'S3B-35/37/38 separator key %s selects width %s with accessible bounds', (key, expected) => {
    const base = shellRoot(); const initial = { ...base, shell: { ...base.shell, width: 300 } };
    scene(rootScene, given(initial), ...mountShellRoot(initial), keydown(role('separator', { name: 'Resize the sidebar' }), key),
      key === 'Tab' || key === 'x' ? expectIgnored() : expectHandled(), settle(),
      expect(role('separator')).toHaveAttr('aria-valuenow', String(expected)), expect(role('separator')).toHaveAttr('aria-valuemin', '220'),
      expect(role('separator')).toHaveAttr('aria-valuemax', '520'), expect(role('separator')).toHaveAttr('aria-orientation', 'vertical'),
      expect(role('separator')).toHaveAttr('tabIndex', '0'), expect(selector('[data-sotai-sidebar]')).toHaveStyle('--sidebar-w', `${expected}px`),
      Command.expectNone());
  });

test('S3B-37 double click restores 280 px after a bounded width change', () => {
  const base = shellRoot(); const initial = { ...base, shell: { ...base.shell, width: 520 } };
  scene(rootScene, given(initial), ...mountShellRoot(initial), doubleClick(role('separator')), settle(), expect(role('separator')).toHaveAttr('aria-valuenow', '280'));
});

for (const [name, options] of [
  ['viewer', { canEdit: false }], ['local', { local: true }],
  ['synthetic folder', { header: { pagePath: 'guides', title: 'Current work plan' } }],
  ['file', { header: { pageId: 'current', pagePath: 'current.pdf', title: 'Current work plan', fileActions: true } }],
] as const) test(`S3B-58/65/73 ${name} cannot start inline rename`, () => {
  scene(rootScene, given(shellRoot('/s/eng/p/current', options)), ...mountShellRoot(shellRoot('/s/eng/p/current', options)), expect(title('Rename')).not.toExist(), expect(crumbBox).not.toExist());
});

test('S3B-66 an editor can draft and cancel rename without committing it', () => {
  scene(rootScene, given(shellRoot()), ...mountShellRoot(shellRoot()), click(title('Rename')), settle(), Mount.resolveAll([routeMount('FocusBreadcrumbRename', shellRoot()), RootMessage.EffectFinished()]), expect(crumbBox).toHaveValue('Current work plan'),
    typeInput(crumbBox, '  Different title  '), settle(), keydown(crumbBox, 'Escape'), settle(), Mount.expectEnded(routeMount('FocusBreadcrumbRename', shellRoot())),
    expect(crumbBox).not.toExist(), expect(role('button', { name: 'Current work plan' })).toExist(), Command.expectNone());
});

test.each(['', '   ', 'Current work plan', '  Current work plan  '])('S3B-66 empty or unchanged rename %j leaves the current title', draft => {
  scene(rootScene, given(shellRoot()), ...mountShellRoot(shellRoot()), click(title('Rename')), settle(), Mount.resolveAll([routeMount('FocusBreadcrumbRename', shellRoot()), RootMessage.EffectFinished()]), typeInput(crumbBox, draft), settle(), blur(crumbBox), settle(), Mount.expectEnded(routeMount('FocusBreadcrumbRename', shellRoot())),
    expect(crumbBox).not.toExist(), expect(role('button', { name: 'Current work plan' })).toExist(), Command.expectNone());
});

test('S3B-79/80/83 native presence exposes count, current names, username and self label', () => {
  const base = shellRoot(); const initial = { ...base, shell: { ...base.shell, presence: people } };
  scene(rootScene, given(initial), ...mountShellRoot(initial), expect(role('button', { name: /2 people here now: Casey.*you.*Robin.*@robin/ })).toHaveText('CR'),
    click(role('button', { name: /2 people here now/ })), settle(),
    Mount.resolveAll([routeMount('ShellPresencePanel', initial), RootMessage.EffectFinished()]), expect(text('Robin')).toExist(), expect(text('@robin')).toExist(),
    Subscription.emit(shellEvent(Message.PresenceChanged({ people: [people[0]] }))), settle(),
    Mount.expectEnded(routeMount('ShellPresencePanel', initial)),
    expect(role('button', { name: /people here now/ })).not.toExist(), expect(text('Robin')).not.toExist());
});
