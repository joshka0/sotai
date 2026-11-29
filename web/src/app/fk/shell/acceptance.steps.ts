import { Command, Mount, type MountMatcher } from 'foldkit/scene';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { LoadStored } from '../../sidebar/page/command';
import { LoadLayout } from '../../sidebar/page/layoutCommand';
import { ClearTokenReveal } from '../../sidebar/page/tokensCommand';
import { ReadMicrosoftLinkReturn } from '../../sidebar/page/microsoftLinkCommand';
import { shellSpace } from './route';
import type { ShellSlot } from '../root/bridge';
import type { Model as RootModel } from '../root/model';
import { authenticatedAuth, locationAt, rootAt } from '../root/acceptance.steps';
import { BridgeEvent } from '../root/bridge';
import { Message as RootMessage } from '../root/message';
import type { HeaderInfo, Message as ShellMessage, Model } from './model';

export const people: Model['presence'] = [
  { key: 'id:owner', name: 'Casey', color: '#124abc', isSelf: true },
  { key: 'id:peer', name: 'Robin', username: 'robin', color: '#4a8123', isSelf: false },
];

export function shellRoot(pathname = '/s/eng/p/current', options: { header?: HeaderInfo | null; canEdit?: boolean; local?: boolean } = {}): RootModel {
  const initial = rootAt(pathname);
  const header = options.header === undefined ? { pageId: 'current', pagePath: 'guides/current.md', title: 'Current work plan' } : options.header;

  return { ...initial, routeLifetime: 2, auth: authenticatedAuth(),
    session: { branch: 1, reporter: 1, subject: 'owner', isAdmin: false },
    shell: { ...initial.shell, lifetime: 2, header,
      headerContext: header ? { space: 'eng', pageId: header.pageId ?? null, pagePath: header.pagePath,
        spaceName: 'Engineering', canEdit: options.canEdit ?? true, isLocal: options.local ?? false,
        ancestors: [{ path: 'guides', title: 'Published guides' }] } : null,
    } };
}

export const shellEvent = (message: ShellMessage, lifetime = 2, generation = 1) => RootMessage.Bridge({
  event: BridgeEvent.Shell({ generation, routeLifetime: lifetime, message }),
});

export const moveTo = (pathname: string, search = '', hash = '') => RootMessage.LocationChanged({ location: locationAt(pathname, search, hash) });

// Scene mounts resolve their lifecycle messages; runtime tests execute them. Only the slots React still draws are
// mounts of the root: the sidebar, the banner, the brand, the connectivity pill, the bell, the timer, the page icon
// and the page actions are native submodels of their own.
export const shellSlot = (slot: ShellSlot, model: RootModel) => ({ name: 'ReactShellSlot', args: {
  slot, generation: model.auth.generation, lifetime: model.shell.lifetime, routeLifetime: null,
} });

export function mountShellRoot(model: RootModel) {
  const mounts: MountMatcher[] = [{ name: 'ReactApplicationRoot' }, { name: 'ReactRouteSlot' },
    { name: 'NativeShellFrame', args: { generation: model.auth.generation, lifetime: model.shell.lifetime } },
    { name: 'ShellResizeHandle', args: { generation: model.auth.generation, lifetime: model.shell.lifetime } },
    ...(['properties', 'content'] as const).map(slot => shellSlot(slot, model))];

  const { rename, presenceOpen, presence } = model.shell;

  if (rename.editing) mounts.push(routeMount('FocusBreadcrumbRename', model));

  if (presenceOpen && presence.length >= 2) mounts.push(routeMount('ShellPresencePanel', model));
  const resolveMounts = Mount.resolveAll(...mounts.map(mount => [mount, RootMessage.EffectFinished()] as const));

  if (!model.session || !shellSpace(model.route)) return [resolveMounts] as const;
  // The first update starts the sidebar: it reads what the browser kept (open rows, the layout) and forgets any token. That draws the shell again, and one more React slot mounts.
  const stored = { space: shellSpace(model.route) ?? '', expanded: [], tagsOpen: false, tagsExpanded: [], agentOpen: false, agentExpanded: [] };
  const subject = model.session.subject;

  const startSidebar = Command.resolveAll([LoadStored({ space: stored.space }), SidebarMessage.LoadedStored({ stored })],
    [LoadLayout({ subject }), SidebarMessage.LoadedLayout({ subject, layout: null })],
    [ClearTokenReveal(), SidebarMessage.EffectFinished()], [ReadMicrosoftLinkReturn(), SidebarMessage.EffectFinished()]);

  // The sidebar's root view watches the browser settings (theme, width) for its whole lifetime.
  return [resolveMounts, startSidebar, Mount.resolveAll([{ name: 'ReactShellSlot' }, RootMessage.EffectFinished()],
    [{ name: 'SidebarWatchSettings' }, SidebarMessage.SettingsChanged({ theme: 'system', width: 'wide' })])] as const;
}

export const routeMount = (name: string, model: RootModel) => ({ name, args: { generation: model.auth.generation, lifetime: model.routeLifetime } });
