import { Schema } from 'effect';
import { StarredPage as StarredPageConstructor } from './schemas';
// Spike (malleable UI): one invented space for the agent surface's tests, live agent runs and browser proof.
// The model is built through the sidebar's own `update`, from the same messages the data layer sends.
// It holds bait from a second space ("finance") that the agent view must never show.
import type { TreeNode } from '@shared/contracts';
import { type Command } from 'foldkit';
import { init } from './init';
import { Message } from './message';
import { type Context, type Model } from './model';
import { update } from './update';

const StarredPageVariants = StarredPageConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const at = '2026-11-01T09:00:00.000Z';

const page = (id: string, title: string, path: string, kind: TreeNode['kind'] = 'doc', children: TreeNode[] = [], order = 0): TreeNode =>
  ({ id, space: 'one', path, kind, title, order, status: 'published', updatedAt: at, children });

export const fixtureTree = (): TreeNode[] => [
  page('folder:guides', 'Guides', 'guides', 'folder', [
    page('p-start', 'Getting started', 'guides/getting-started.md', 'doc', [], 0),
    page('p-style', 'Style guide', 'guides/style-guide.md', 'doc', [], 1),
  ], 0),
  page('p-release', 'Release notes', 'release-notes.md', 'doc', [page('p-v2', 'Version 2.0', 'release-notes/version-2-0.md')], 1),
  page('p-roadmap', 'Roadmap', 'roadmap.md', 'doc', [], 2),
  page('p-onboarding', 'Onboarding checklist', 'onboarding-checklist.md', 'doc', [], 3),
  page('folder:agent', '.agent', '.agent', 'folder', [page('p-rules', 'Rules', '.agent/rules.md')], 4),
];

export const fixtureContext = (overrides: Partial<Context> = {}): Context => ({
  generation: 1, lifetime: 1, space: 'one', subject: 'user-ada', userName: 'Ada Example', username: 'ada', isAdmin: false,
  errorReporting: true, replayAvailable: false, demo: false, microsoftSignIn: false, locale: 'en',
  memberships: { one: 'editor', finance: 'viewer' }, activeId: null, folderPath: null, graphActive: false,
  ...overrides,
});

/** The messages that fill the sidebar, as the data layer would send them. */
export const fixtureMessages = (): ReadonlyArray<Message> => [
  Message.LoadedStored({ stored: { space: 'one', expanded: [], tagsOpen: false, tagsExpanded: [], agentOpen: false, agentExpanded: [] } }),
  Message.GotSpaces({ spaces: [{ slug: 'one', name: 'Acme Handbook' }, { slug: 'finance', name: 'Finance' }] }),
  Message.GotTree({ space: 'one', status: 'ready', tree: { tree: fixtureTree() } }),
  Message.GotStars({ stars: { spaces: ['finance'], pages: ['p-roadmap', 'f-secret'] } }),
  Message.LoadedStarredPage({ id: 'f-secret', page: StarredPageVariants.Ready.make({ space: 'finance', title: 'Finance bait: salary bands' }) }),
  Message.GotTags({ tags: [{ tag: 'howto', pages: 3 }, { tag: 'howto/setup', pages: 1 }, { tag: 'release', pages: 2 }] }),
  Message.GotChanges({ changes: [
    { id: 'c-1', action: 'page.rename', pageId: 'p-roadmap', space: 'one', before: { title: 'Plans', path: 'plans.md', parentPath: '', slug: 'plans', updatedAt: at }, after: { title: 'Roadmap', path: 'roadmap.md', parentPath: '', slug: 'roadmap', updatedAt: at }, at },
    { id: 'c-finance', action: 'page.rename', pageId: 'f-secret', space: 'finance', after: { title: 'Finance bait: salary bands', path: 'bands.md', parentPath: '', slug: 'bands', updatedAt: at }, at },
  ] }),
];

/** The filled sidebar of a person with the given context. Commands are not run: the caller sees only the model. */
export const fixtureModel = (overrides: Partial<Context> = {}): Model =>
  fixtureMessages().reduce((model, message) => update(model, message).model, init(fixtureContext(overrides)).model);

const renamed = (nodes: TreeNode[], id: string, title: string): TreeNode[] =>
  nodes.map(node => node.id === id ? { ...node, title } : { ...node, children: renamed(node.children, id, title) });

const without = (nodes: TreeNode[], id: string): TreeNode[] =>
  nodes.flatMap(node => node.id !== id ? [{ ...node, children: without(node.children, id) }] : []);

/**
 * A stand-in for the server and the query cache: the messages the data layer would send after one effect, as
 * computed from the model when the effect starts. It accepts every effect; the real server checks each one
 * against the person's rights.
 */
/** A command as the stand-in reads it: its name and its arguments. */
type CommandCall = Pick<Command.Command<Message>, 'name' | 'args'>;

export const fixtureReplies = (model: Model, command: CommandCall): ReadonlyArray<Message> => {
  const args = command.args ?? {};

  if (command.name === 'SidebarToggleStar' && model.stars) {
    const key = args.kind === 'space' ? 'spaces' : 'pages';
    const list = model.stars[key].filter(id => id !== args.id);

    return [Message.GotStars({ stars: { ...model.stars, [key]: args.starred ? [...list, String(args.id)] : list } })];
  }

  if (command.name === 'SidebarRenamePage' && model.tree) return [
    Message.GotTree({ space: model.context.space, status: 'ready', tree: { tree: renamed(model.tree.tree, String(args.id), String(args.title)) } }),
    Message.RenameSettled({ id: String(args.id), ok: true }),
  ];

  if (command.name === 'SidebarDeletePage' && model.tree) return [
    Message.GotTree({ space: model.context.space, status: 'ready', tree: { tree: without(model.tree.tree, String(args.id)) } }),
    Message.DeleteSettled({ id: String(args.id), ok: true }),
  ];

  return [];
};

/** The stand-in's replies folded into the model at once (the live harness has no runtime). Commands they start are dropped. */
export const fixtureServe = (model: Model, commands: ReadonlyArray<CommandCall>): Model => {
  let next = model;

  for (const command of commands) for (const reply of fixtureReplies(next, command)) next = update(next, reply).model;

  return next;
};
