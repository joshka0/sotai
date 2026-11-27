// Fixtures for the table parity tests (docs/foldkit/table-parity-failures-*.md): a table with two saved views, and the Messages the Foldkit tabs and menus send.
import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import type { TableDoc, TableView } from '@shared/contracts';
import { Message } from './message';
import type { Model } from './model';
import { IDENTITY, KEY, PAGE, VIEW, makeDoc, readyModel, send } from './acceptance.steps';
import { ClearDraft, CreateView, SaveDraft } from './viewCommand';
import { CreateRows, FocusControl } from './command';
import { DownloadText, RunExport } from './fileCommand';
import { ApplyPaste } from './pasteCommand';
import { argsOf, type Step } from './acceptance.steps';

export const ALL: TableView = { ...VIEW, id: 'v1', name: 'All tasks' };

export const OPEN: TableView = {
  ...VIEW,
  id: 'v2',
  name: 'Open work',
  icon: '🚧',
  filter: { op: 'and', rules: [{ column: 'qty', operator: 'gt', value: 10 }] },
  sort: [{ column: 'qty', dir: 'desc' }],
  frozen: 1,
  rowHeight: 'medium',
};

export const twoViews = (count = 30, overrides: Partial<TableDoc> = {}): TableDoc =>
  makeDoc(count, { views: [ALL, OPEN], head: '# Weekly plan\n', ...overrides });

export const parityModel = (options: Parameters<typeof readyModel>[1] = {}, doc = twoViews()): Model => readyModel(doc, options);

export const pickTab = (id: string, index: number) => Message.GotTabs({ message: FoldkitTabs.Message.SelectedTab({ index, value: id }) });

export const pickViewAction = (item: 'rename' | 'duplicate' | 'delete') =>
  Message.GotViewMenu({ message: FoldkitMenu.Message.SelectedItem({ index: 0, item }) });

export const pickAddView = (item: 'empty' | 'copy') => Message.GotAddViewMenu({ message: FoldkitMenu.Message.SelectedItem({ index: 0, item }) });

export const pickColumnAction = (colId: string, item: string) =>
  Message.GotColumnMenu({ colId, message: FoldkitMenu.Message.SelectedItem({ index: 0, item }) });

const nameOf = (command: { name: string }) => command.name;

export const createdViews = (step: Step) => argsOf(step, nameOf(CreateView({ key: '', name: '', from: null })));

export const clearedDrafts = (step: Step) => argsOf(step, nameOf(ClearDraft({ pageId: '', viewId: '' })));

export const savedDrafts = (step: Step) => argsOf(step, nameOf(SaveDraft({ pageId: '', base: ALL, draft: null })));

export const exports = (step: Step) => argsOf(step, nameOf(RunExport({ format: '', doc: twoViews(), rows: [], columns: [], includeIds: false })));

export const downloads = (step: Step) => argsOf(step, nameOf(DownloadText({ title: '', format: '', text: '' })));

export const pasteRuns = (step: Step) => argsOf(step, nameOf(ApplyPaste({ key: '', doc: twoViews(), columns: null, rows: [], mode: 'append' })));

export const createdRows = (step: Step) => argsOf(step, nameOf(CreateRows({ key: '', at: 0, rows: [] })));

export const focused = (step: Step) => argsOf(step, nameOf(FocusControl({ id: '' }))).map((args) => String(args.id));

export { KEY, PAGE, send };

export const viewIds = (model: Model) => model.doc?.views.map((view) => view.id) ?? [];

// ---- Scene helpers
import i18next from 'i18next';
import type { HtmlBuilder } from 'foldkit/html';
import { view } from './view';
import { update } from './update';

/** The page in the language its model holds, so a language switch can be driven by a Message. */
export const parityScene = {
  update,
  view: (model: Model, h: HtmlBuilder<Message>) =>
    view(model, { t: (name, values) => String(i18next.getFixedT(model.locale, 'tables')(name, values)), identity: IDENTITY }, h),
};

import { Mount, attr, findAll, textContent, type SceneSimulation } from 'foldkit/scene';
import { HintEvents, PanelEvents } from './panelEvents';
import { ResizeEvents } from './headerEvents';
import { MenuEvents } from './menuEvents';
import { GuardAskName } from './askView';
import { GridEvents, TableRoom } from './events';

type Sim = SceneSimulation<any, any, any>;

type Node_ = Sim['html'];

/** The Mounts of a page with the given extras open: its grid and room always, then whichever panel, hint, resize, menu or name field is showing. */
export const resolve = (...extra: ReadonlyArray<'panel' | 'hint' | 'resize' | 'menu' | 'guard'>) =>
  Mount.resolveAll(
    [TableRoom({ key: KEY, pageId: PAGE, identity: IDENTITY }), Message.Completed()],
    [GridEvents(), Message.Completed()],
    ...extra.map((name) =>
      name === 'panel'
        ? ([PanelEvents, Message.Completed()] as const)
        : name === 'hint'
          ? ([HintEvents, Message.Completed()] as const)
          : name === 'resize'
            ? ([ResizeEvents, Message.Completed()] as const)
            : name === 'menu'
              ? ([MenuEvents, Message.Completed()] as const)
              : ([GuardAskName, Message.Completed()] as const),
    ),
  );

export const byRole = (sim: Sim, role: string): ReadonlyArray<Node_> => findAll(sim.html, `[role="${role}"]`);

export const attrOf = (node: Node_, name: string): string | undefined => {
  const found = attr(node, name);

  return found._tag === 'Some' ? found.value : undefined;
};

export const nameOf2 = (node: Node_): string => attrOf(node, 'aria-label') ?? textContent(node);

export const buttons = (sim: Sim): ReadonlyArray<string> => findAll(sim.html, 'button').map(nameOf2);

export const hasButton = (sim: Sim, name: string | RegExp): boolean =>
  buttons(sim).some((label) => (typeof name === 'string' ? label === name : name.test(label)));

export const text = (sim: Sim): string => textContent(sim.html);
