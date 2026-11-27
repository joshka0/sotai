// @vitest-environment jsdom
// Late Keep/Revert must preserve successor stages and values; current choices must settle their own stage.
// Extends the teardown author's reproduction through the real root and session updates.
import { Predicate, Schema } from 'effect';
import { BridgeEvent } from './bridge';
import { describe, expect, it } from 'vitest';
import { authenticated, locationAt, rootAt } from './acceptance.steps';
import { hostOf, withAgentHost } from './agentHostState';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';
import { Message as SessionMessage } from '../session/message';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { openConfluenceImport } from '../../sidebar/page/updateConfluence';
import { Message as SettingsMessage } from '../../settings/page/message';
import { AppearanceState, SpacesState } from '../../settings/page/model';
import { valueOf } from '../../settings/page/rules';

type Screen = 'sidebar' | 'settings';
type Lease = Readonly<{ generation: number; lifetime: number }>;

const leaseOf = (root: Model, screen: Screen): Lease => ({
  generation: root.session!.reporter,
  lifetime: screen === 'sidebar' ? root.shell.lifetime : root.routeLifetime,
});

const choose = (screen: Screen, lease: Lease, keep: boolean): Message => screen === 'sidebar'
  ? Message.Sidebar({ ...lease, message: SidebarMessage.ChoseStage({ keep }) })
  : Message.SpaceSettings({ lifetime: lease.lifetime, message: SettingsMessage.ChoseStage({ keep }) });

const valuesOf = (root: Model, screen: Screen) => screen === 'sidebar'
  ? root.sidebar?.model.dialog
  : Predicate.isTagged(root.child, 'SpaceSettings') ? valueOf(root.child.model, 'site.json') : null;

const start = (screen: Screen) => update(rootAt(screen === 'sidebar' ? '/s/one' : '/s/one/settings'), authenticated()).model;

const stage = (initial: Model, screen: Screen): Model => {
  let root = initial;

  if (screen === 'sidebar') {
    const sidebar = root.sidebar!;
    root = { ...root, sidebar: { ...sidebar, model: openConfluenceImport(sidebar.model).model } };
  } else {
    const lifetime = root.routeLifetime;
    root = update(root, Message.SpaceSettings({ lifetime, message: SettingsMessage.GotSpaces({
      spaces: SpacesState.pipe(Schema.toTaggedUnion('_tag')).cases.Ready.make({ info: { name: 'One', role: 'admin' } }),
    }) })).model;
    root = update(root, Message.SpaceSettings({ lifetime, message: SettingsMessage.GotAppearance({
      appearance: AppearanceState.pipe(Schema.toTaggedUnion('_tag')).cases.Ready.make({ data: {
        files: [{ file: 'site.json', path: '.sotai/site.json', exists: true, etag: 'one', content: '{"v":1,"title":"Original"}', source: 'sotai', warnings: [] }],
        assets: [], isPublic: false,
      } }),
    }) })).model;
  }

  root = { ...root, agentSurface: true };
  root = withAgentHost(root, { model: root }).model;
  root = update(root, Message.Bridge({ event: BridgeEvent.Agent({
    ...leaseOf(root, screen),
    name: screen === 'sidebar' ? 'sidebar.EditedConfluenceField' : 'settings.EditedSite',
    args: screen === 'sidebar' ? { field: 'pageUrl', value: 'https://example.com/wiki/page' } : { key: 'title', value: 'Agent title' },
  }) })).model;
  expect(hostOf(root, screen)?.stage).toMatchObject({ after: screen === 'sidebar' ? { pageUrl: 'https://example.com/wiki/page' } : { title: 'Agent title' } });

  return root;
};

for (const screen of ['sidebar', 'settings'] as const) describe(`${screen} stage choices`, () => {
  for (const keep of [true, false]) {
    it(`current ${keep ? 'Keep' : 'Revert'} settles its own staged form`, () => {
      const root = stage(start(screen), screen);
      const result = update(root, choose(screen, leaseOf(root, screen), keep));
      expect(hostOf(result.model, screen)?.stage).toBeNull();
      const values = valuesOf(result.model, screen);

      if (screen === 'sidebar') expect(values).toMatchObject({ pageUrl: keep ? 'https://example.com/wiki/page' : '' });
      else expect(values).toContain(keep ? 'Agent title' : 'Original');
    });

    for (const retirement of ['session', 'route'] as const) it(`${retirement} retirement rejects old ${keep ? 'Keep' : 'Revert'}`, () => {
      let root = start(screen);
      const old = leaseOf(root, screen);

      if (retirement === 'session') {
        root = update(root, Message.Session({ message: SessionMessage.Unauthorized({ generation: old.generation }) })).model;
        root = update(root, Message.Session({ message: SessionMessage.Released({ generation: old.generation }) })).model;
        root = update(root, authenticated({ sequence: root.auth.sequence })).model;
        expect(root.session!.reporter).toBeGreaterThan(old.generation);
      } else {
        const location = root.location;
        root = update(root, Message.LocationChanged({ location: locationAt('/') })).model;
        root = update(root, Message.LocationChanged({ location })).model;
        expect(root.session!.reporter).toBe(old.generation);
      }

      root = stage(root, screen);
      expect(leaseOf(root, screen).lifetime).toBeGreaterThan(old.lifetime);
      const result = update(root, choose(screen, old, keep));
      expect(hostOf(result.model, screen)).toEqual(hostOf(root, screen));
      expect(valuesOf(result.model, screen)).toEqual(valuesOf(root, screen));
      expect(result.commands ?? []).toEqual([]);
    });
  }

  it('rejects an ordinary edit from the retired session', () => {
    let root = start(screen);
    const old = leaseOf(root, screen);
    root = update(root, Message.Session({ message: SessionMessage.Unauthorized({ generation: old.generation }) })).model;
    root = update(root, Message.Session({ message: SessionMessage.Released({ generation: old.generation }) })).model;
    root = update(root, authenticated({ sequence: root.auth.sequence })).model;
    root = stage(root, screen);
    const message = screen === 'sidebar'
      ? Message.Sidebar({ ...old, message: SidebarMessage.EditedConfluenceField({ field: 'pageUrl', value: 'https://example.com/old' }) })
      : Message.SpaceSettings({ lifetime: old.lifetime, message: SettingsMessage.EditedSite({ key: 'title', value: 'Old title' }) });
    const result = update(root, message);
    expect(hostOf(result.model, screen)).toEqual(hostOf(root, screen));
    expect(valuesOf(result.model, screen)).toEqual(valuesOf(root, screen));
    expect(result.commands ?? []).toEqual([]);
  });
});

for (const keep of [true, false]) it(`sidebar rejects ${keep ? 'Keep' : 'Revert'} with only a stale generation`, () => {
  const root = stage(start('sidebar'), 'sidebar');
  const lease = leaseOf(root, 'sidebar');
  const result = update(root, choose('sidebar', { ...lease, generation: lease.generation - 1 }, keep));
  expect(hostOf(result.model, 'sidebar')).toEqual(hostOf(root, 'sidebar'));
  expect(valuesOf(result.model, 'sidebar')).toEqual(valuesOf(root, 'sidebar'));
  expect(result.commands ?? []).toEqual([]);
});
