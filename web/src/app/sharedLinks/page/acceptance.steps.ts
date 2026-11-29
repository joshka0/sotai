import { Effect } from 'effect';
import type { ManagedShareLink } from '@shared/managedShareLink';
import i18next from 'i18next';
import type { HtmlBuilder } from 'foldkit/html';
import '../../i18n/register';
import { TrashEffects, type ToastNotice } from '../../fk/uiEffects';
import { Message } from './message';
import { type Model, type Row } from './model';
import { init, update } from './update';
import { view } from './view';

/** A link as `GET /api/me/share-links` sends it. */
export const roadmapLink: ManagedShareLink = {
  id: 'tok-roadmap-7Hq2', mode: 'view', url: 'https://wiki.example.com/share/tok-roadmap-7Hq2', mdUrl: 'https://wiki.example.com/share/tok-roadmap-7Hq2.md',
  createdAt: '2026-10-01T09:30:00.000Z', createdBy: 'Ada Admin', includeChildren: false,
  page: { id: 'page-roadmap', title: 'Quarterly roadmap', space: 'eng', spaceName: 'Engineering' },
  createdByName: 'Ada Admin', expiresAt: '2026-12-31T12:00:00.000Z', works: true,
};

export const handbookLink: ManagedShareLink = {
  id: 'tok-handbook-Zp9x', mode: 'view', url: 'https://wiki.example.com/share/tok-handbook-Zp9x', mdUrl: 'https://wiki.example.com/share/tok-handbook-Zp9x.md',
  createdAt: '2026-09-15T14:05:00.000Z', createdBy: 'Eli Editor', includeChildren: false,
  page: { id: 'page-handbook', title: 'Team handbook', space: 'ops', spaceName: 'Operations' },
  createdByName: 'Eli Editor', expiresAt: null, works: false,
};

/** The row key that a scene gives a link. A real load makes the keys up: see `addresses.ts`. */
export const rowKey = (link: ManagedShareLink): string => `row-${link.page.id}`;

/** The row the Model keeps for a link: everything but the token and the address. */
export const rowOf = (link: ManagedShareLink): Row => rowFrom(link, rowKey(link));

export const rowFrom = ({ page, createdByName, createdAt, expiresAt, works }: ManagedShareLink, id: string): Row => ({
  id, pageId: page.id, title: page.title, space: page.space, spaceName: page.spaceName, createdByName, createdAt, expiresAt, works,
});

export const loadingModel = (): Model => init({ locale: 'en' }).model;

export const readyModel = (links: ReadonlyArray<ManagedShareLink> = [roadmapLink, handbookLink], overrides: Partial<Model> = {}): Model => ({
  ...loadingModel(), list: { _tag: 'Ready', rows: links.map(rowOf) }, ...overrides,
});

export const sharedLinksScene = {
  update,
  view: (model: Model, h: HtmlBuilder<Message>) => view(model, { t: (key, values) => String(i18next.getFixedT(model.locale, 'app')(key, values)) }, h),
};

export const stamp = (iso: string): string => new Date(iso).toLocaleString('en-GB');

/** Runs a Command's effect with a toast log, as the shell does with its toast service. */
export const runCommand = async <M>(command: Readonly<{ effect: Effect.Effect<M, never, TrashEffects> }>) => {
  const toasts: ToastNotice[] = [];

  const message = await Effect.runPromise(command.effect.pipe(
    Effect.provideService(TrashEffects, TrashEffects.of({ toast: notice => Effect.sync(() => { toasts.push(notice); }), invalidate: () => Effect.void }))));

  return { message, toasts };
};
