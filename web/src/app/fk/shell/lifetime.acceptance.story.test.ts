// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { given, message, model, story, Command } from 'foldkit/story';
import { Message as RootMessage } from '../root/message';
import { update } from '../root/update';
import { Message as SessionMessage } from '../session/message';
import { authenticated } from '../root/acceptance.steps';
import { withHeader } from '../root/headerUpdate';
import { withSidebar } from '../root/sidebarUpdate';
import { shellEvent, shellRoot, moveTo, people } from './acceptance.steps';
import { Message } from './model';

/** The root after its first update: the sidebar and the header start with the session, so a model that must keep its identity has to have them already. */
const started = (model: ReturnType<typeof shellRoot>) => withHeader(withSidebar({ model })).model;

const send = (initial: ReturnType<typeof shellRoot>, input: RootMessage) => update(initial, input).model;

test.each(['HeaderChanged', 'HeaderContextChanged', 'PresenceChanged', 'OpenSearch', 'SetWidth'] as const)(
  'S3B-04/05/06/64/68/82 stale %s from A cannot alter the later A after A-B-A',
  (kind) => {
    const first = shellRoot();
    const next = send(send(first, moveTo('/s/eng/p/second')), moveTo('/s/eng/p/current'));
    const current = send(next, shellEvent(Message.HeaderChanged({ info: { pageId: 'current', pagePath: 'current.md', title: 'Current version' } }), 4));

    const stale =
      kind === 'HeaderChanged'
        ? Message.HeaderChanged({ info: { pageId: 'old', pagePath: 'old.md', title: 'Private retired title' } })
        : kind === 'HeaderContextChanged'
          ? Message.HeaderContextChanged({
              context: { space: 'old', pageId: 'old', pagePath: 'old.md', spaceName: 'Old workspace', canEdit: true, isLocal: false, ancestors: [] },
            })
          : kind === 'PresenceChanged'
            ? Message.PresenceChanged({ people })
            : kind === 'OpenSearch'
              ? Message.OpenSearch({ query: 'private old query' })
              : Message.SetWidth({ width: 520 });

    story(
      update,
      given(current),
      message(shellEvent(stale)),
      model((value) => {
        expect(value).toBe(current);
        expect(value.routeLifetime).toBe(4);
        expect(value.shell.header?.title).toBe('Current version');
        expect(value.shell.presence).toEqual([]);
        expect(value.shell.searchOpen).toBe(false);
        expect(value.shell.width).toBe(280);
      }),
      Command.expectNone(),
    );
  },
);

test('S3B-05/09 publications from another generation cannot change the current shell', () => {
  const initial = started(shellRoot());
  story(
    update,
    given(initial),
    message(shellEvent(Message.OpenSearch({ query: 'former account' }), 2, 0)),
    message(shellEvent(Message.HeaderChanged({ info: null }), 2, 0)),
    model((value) => {
      expect(value).toBe(initial);
      expect(value.shell.searchOpen).toBe(false);
      expect(value.shell.header?.title).toBe('Current work plan');
    }),
    Command.expectNone(),
  );
});

test('S3B-08 same-principal refresh keeps the shell lifetime, metadata and open feature inputs', () => {
  const base = shellRoot();
  const initial = { ...base, shell: { ...base.shell, searchOpen: true, searchQuery: 'saved query', presence: people } };
  const reading = send(initial, RootMessage.Session({ message: SessionMessage.Refresh({ generation: 1 }) }));
  const settled = send(reading, authenticated({ sequence: 2 }));
  expect(settled.routeLifetime).toBe(2);
  expect(settled.shell).toBe(initial.shell);
  expect(settled.session?.reporter).toBe(1);
});

test('S3B-09/77/91 retirement clears private header, search, rename and presence before admission', () => {
  const base = shellRoot();

  const initial = {
    ...base,
    title: 'Private title',
    shell: {
      ...base.shell,
      searchOpen: true,
      searchQuery: 'private query',
      presence: people,
      presenceOpen: true,
      rename: { editing: true, draft: 'private draft', optimistic: 'private optimistic title', sequence: 4 },
    },
  };

  const retired = send(initial, RootMessage.Session({ message: SessionMessage.Unauthorized({ generation: 1 }) }));
  expect(retired.session).toBeNull();
  expect(retired.title).toBe(retired.brand);
  expect(retired.shell.header).toBeNull();
  expect(retired.shell.headerContext).toBeNull();
  expect(retired.shell.searchOpen).toBe(false);
  expect(retired.shell.presence).toEqual([]);
  expect(retired.shell.presenceOpen).toBe(false);
  expect(retired.shell.rename).toEqual({ editing: false, draft: '', optimistic: null, sequence: 5 });
  expect(retired.auth.phase._tag).toBe('Retiring');
});

test('S3B-26/27/31 sidebar lifetime survives page and space changes while page metadata does not', () => {
  const base = shellRoot();
  const initial = { ...base, shell: { ...base.shell, collapsed: true, width: 416, mobileOpen: true } };
  const same = send(initial, moveTo('/s/eng/p/current', '?row=two', '#heading'));
  expect(same.shell).toBe(initial.shell);
  expect(same.routeLifetime).toBe(2);
  const next = send(same, moveTo('/s/other/p/next'));
  expect(next.shell.lifetime).toBe(2);
  expect(next.shell.collapsed).toBe(true);
  expect(next.shell.width).toBe(416);
  expect(next.shell.mobileOpen).toBe(false);
  expect(next.shell.header).toBeNull();
  expect(next.shell.headerContext).toBeNull();
});

test('S3B-52/53 repeated search requests replace the query and create fresh dialog inputs', () => {
  const first = send(shellRoot(), shellEvent(Message.OpenSearch({ query: 'tag:notes/日本語' })));
  const closed = send(first, shellEvent(Message.CloseSearch()));
  const next = send(closed, shellEvent(Message.OpenSearch({ query: '' })));
  expect(first.shell.searchQuery).toBe('tag:notes/日本語');
  expect(next.shell.searchQuery).toBe('');
  expect(next.shell.searchVersion).toBe(first.shell.searchVersion + 1);
  expect(next.shell.searchOpen).toBe(true);
});

test('S3B-56/57 resolved home metadata uses the published page ID and table view data', () => {
  const initial = shellRoot('/s/eng', { header: null });

  const table = {
    activeViewId: 'view-b',
    views: [
      { id: 'view-a', name: 'All entries' },
      { id: 'view-b', name: 'Current work' },
    ],
  };

  const next = send(
    initial,
    shellEvent(Message.HeaderChanged({ info: { pageId: 'resolved-home', pagePath: 'index.md', title: 'Workspace home', icon: '📘', table } })),
  );

  expect(next.shell.header).toEqual({ pageId: 'resolved-home', pagePath: 'index.md', title: 'Workspace home', icon: '📘', table });
  expect(next.route._tag).toBe('SpaceHome');
});

test('S3B-59/74 replacing a table with a file drops the former view metadata', () => {
  const initial = shellRoot('/s/eng/p/current', {
    header: { pageId: 'table', pagePath: 'table.md', title: 'Entries', table: { activeViewId: 'saved', views: [{ id: 'saved', name: 'Saved view' }] } },
  });

  const next = send(initial, shellEvent(Message.HeaderChanged({ info: { pageId: 'file', pagePath: 'file.pdf', title: 'File', fileActions: true } })));
  expect(next.shell.header).toEqual({ pageId: 'file', pagePath: 'file.pdf', title: 'File', fileActions: true });
  expect(next.shell.headerContext).toBeNull();
});

test('S3B-60 stale header context for another page or workspace cannot grant rename permission', () => {
  const initial = started(shellRoot('/s/eng/p/current', { canEdit: false }));
  const headerContext = initial.shell.headerContext;

  if (!headerContext) throw new Error('header context fixture is missing');

  for (const context of [
    { ...headerContext, space: 'other', canEdit: true },
    { ...headerContext, pageId: 'other', canEdit: true },
    { ...headerContext, pagePath: 'other.md', canEdit: true },
  ])
    expect(send(initial, shellEvent(Message.HeaderContextChanged({ context })))).toBe(initial);
});

test('S3B-67/68 rename failure rolls back the current optimistic title and ignores a former sequence', () => {
  let current = shellRoot();

  for (const message of [Message.StartRename(), Message.EditRename({ draft: '  New title  ' }), Message.CommitRename()])
    current = send(current, shellEvent(message));
  expect(current.shell.rename.optimistic).toBe('New title');
  expect(current.shell.rename.editing).toBe(false);
  expect(send(current, shellEvent(Message.RenameSettled({ sequence: 0, error: 'Old error' })))).toBe(current);
  const failed = send(current, shellEvent(Message.RenameSettled({ sequence: 1, error: 'Current error' })));
  expect(failed.shell.rename.optimistic).toBeNull();
  expect(failed.shell.header?.title).toBe('Current work plan');
});

test('S3B-82/86 pointer return supersedes the pending presence-close timer', () => {
  const base = shellRoot();
  const initial = { ...base, shell: { ...base.shell, presence: people } };
  const opened = send(initial, shellEvent(Message.PresenceEnter()));
  const leaving = send(opened, shellEvent(Message.PresenceLeave()));
  const returned = send(leaving, shellEvent(Message.PresenceEnter()));
  expect(send(returned, shellEvent(Message.PresenceCloseDue({ sequence: leaving.shell.presenceSequence })))).toBe(returned);
  expect(returned.shell.presenceOpen).toBe(true);
});

test('S3B-88/89/90 a current title publication applies and a retired route cannot overwrite it', () => {
  const current = send(shellRoot(), RootMessage.Bridge({ event: { _tag: 'TitleChanged', routeLifetime: 2, title: 'Current document title' } }));
  expect(current.title).toBe('Current document title');
  expect(send(current, RootMessage.Bridge({ event: { _tag: 'TitleChanged', routeLifetime: 1, title: 'Former private title' } }))).toBe(current);
  const next = send(current, moveTo('/public/eng'));
  expect(next.title).toBe(next.brand);
  expect(next.shell.header).toBeNull();
  expect(next.session).toBeNull();
});
