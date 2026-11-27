import type { TreeNode } from '@shared/contracts';
import { QueryClient } from '@tanstack/react-query';
import * as Dialog from '@foldkit/ui/dialog';
import { Effect, Stream } from 'effect';
import type { HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import '../../i18n/register';
import { Command, Mount } from 'foldkit/scene';
import { Message } from './message';
import type { Model } from './model';
import { authzStream, treeStream } from './observers';
import { init, update } from './update';
import { view } from './view';

export const dialogId = 'folder-acceptance-dialog';

export const SPACE = 'eng';

type NodeInput = Partial<TreeNode> & Pick<TreeNode, 'id' | 'path'>;

export const node = (input: NodeInput): TreeNode => ({
  space: SPACE, kind: 'doc', title: input.path.split('/').pop() ?? input.path, order: 0, status: 'published',
  updatedAt: '2026-08-20T10:00:00.000Z', children: [], ...input,
});

/** One folder with one entry of every kind a listing draws, and a nested folder. */
export const kinds = [
  node({ id: 'p-plan', path: 'notes/plan.md', title: 'Quarterly plan', order: 10 }),
  node({ id: 'p-board', path: 'notes/roadmap.excalidraw.svg', kind: 'board', title: 'Roadmap', order: 20 }),
  node({ id: 'p-table', path: 'notes/budget.table.md', kind: 'table', title: 'Budget', order: 30 }),
  node({ id: 'p-form', path: 'notes/intake.form.md', kind: 'form', title: 'Intake', order: 40 }),
  node({ id: 'p-pdf', path: 'notes/spec.pdf', kind: 'pdf', title: 'Spec', order: 50 }),
  node({ id: 'p-base', path: 'notes/people.base', kind: 'base', title: 'People', order: 60 }),
  node({ id: 'p-docx', path: 'notes/contract.docx', kind: 'office', title: 'Contract', order: 70 }),
  node({ id: 'p-xlsx', path: 'notes/ledger.xlsx', kind: 'office', title: 'Ledger', order: 80 }),
  node({ id: 'p-pptx', path: 'notes/pitch.pptx', kind: 'office', title: 'Pitch', order: 90 }),
  node({ id: 'dir:notes/archive', path: 'notes/archive', kind: 'folder', title: 'Archive', order: 100, children: [node({ id: 'p-old', path: 'notes/archive/old.md', title: 'Old minutes' })] }),
];

export const notes = node({ id: 'dir:notes', path: 'notes', kind: 'folder', title: 'Meeting notes', children: kinds });

export const docs = node({ id: 'dir:docs', path: 'docs', kind: 'folder', title: 'Documentation', children: [
  node({ id: 'p-guide', path: 'docs/guide.md', title: 'Guide' }),
  node({ id: 'dir:docs/archive', path: 'docs/archive', kind: 'folder', title: 'Archive', children: [node({ id: 'p-docs-old', path: 'docs/archive/legacy.md', title: 'Legacy guide' })] }),
] });

/** Shares the prefix `notes` without being under it. */
export const notesOld = node({ id: 'dir:notes-old', path: 'notes-old', kind: 'folder', title: 'Old notes' });

export const emptyDir = node({ id: 'dir:empty', path: 'empty', kind: 'folder', title: 'Empty folder' });

export const tree = (): TreeNode[] => [notes, docs, emptyDir, notesOld];

export const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

export const info = (id: string, can: Record<string, boolean>, type = 'folder') => ({ id, type, role: 'editor', can });

export const owner = { create: true, move: true, delete: true };

const first = <A>(stream: Stream.Stream<A>) => Effect.runPromise(Stream.runCollect(stream.pipe(Stream.take(1)))).then(items => [...items][0]!);

/** A folder screen at `path` in the state the shared cache puts it in: the tree is there, and the node answer if given. */
export async function folderScreen(path: string, options: { tree?: TreeNode[]; space?: string; can?: Record<string, boolean>; type?: string } = {}): Promise<Model> {
  const space = options.space ?? SPACE;
  const queryClient = client();
  queryClient.setQueryData(['tree', space], { tree: options.tree ?? tree() });
  let model = init({ space, path, locale: 'en', dialogId }).model;
  model = update(model, await first(treeStream(queryClient, space, path))).model;

  if (model.listing._tag === 'Ready' && options.can) {
    queryClient.setQueryData(['node', model.listing.folder.id], info(model.listing.folder.id, options.can, options.type));
    model = update(model, await first(authzStream(queryClient, model.listing.folder.id))).model;
  }

  return model;
}

export const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'app')(key, values));

export const folderView = (model: Model, h: HtmlBuilder<Message>) => view(model, { t }, h);

export const folderScene = { update, view: folderView };

const focusSelector = '[autofocus]';

export const showDialog = () => [
  Command.expectExact(Dialog.ShowDialog({ id: dialogId, focusSelector })),
  Command.resolveAllExact([Dialog.ShowDialog({ id: dialogId, focusSelector }), Dialog.Message.SucceededShowDialog()]),
  Mount.resolveAll([Dialog.AcquireResources({ id: dialogId, focusSelector }), Dialog.Message.SucceededAcquireResources()]),
  Command.expectNone(),
];

export const closeDialog = () => [
  Command.resolveAllExact([Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()]),
  Mount.expectEnded(Dialog.AcquireResources({ id: dialogId, focusSelector })),
];
