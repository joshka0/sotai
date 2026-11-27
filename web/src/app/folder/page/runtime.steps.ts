import type { QueryClient } from '@tanstack/react-query';
import { Effect, Layer, Schema, Stream } from 'effect';
import { Runtime, Subscription } from 'foldkit';
import { vi } from 'vitest';
import { NavigationEffect } from '../../fk/uiEffects';
import { QueryStore } from '../../sidebar/page/store';
import { dialogId, folderView } from './acceptance.steps';
import { Message } from './message';
import { Model } from './model';
import { authzStream, membershipStream, treeStream } from './observers';
import { init, update } from './update';

// jsdom has no native dialog API. This stands in for the browser's modal behaviour: open attribute, close event, and every element counts as visible.
export function installDialogShim() {
  const show = function show(this: HTMLDialogElement) { this.setAttribute('open', ''); };

  Element.prototype.checkVisibility = () => true;
  HTMLDialogElement.prototype.show = show; HTMLDialogElement.prototype.showModal = show;
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
}

let counter = 0;

/**
 * The folder screen as the shell runs it: the shipped init, update and view, the shipped tree, node and role observers on
 * a shared query client, and the shipped commands. Only the root's lifetime guard and the navigation sink are the test's.
 */
export function startFolder(client: QueryClient, flags: { space: string; path: string; member?: boolean }) {
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = `folder-runtime-${++counter}`;
  wrapper.append(container); document.body.append(wrapper);
  const navigations: string[] = [];

  const subscriptions = Subscription.make<Model, Message>()(entry => ({
    tree: entry({ space: Schema.String, path: Schema.String }, {
      modelToDependencies: model => ({ space: model.space, path: model.path }),
      dependenciesToStream: ({ space, path }) => treeStream(client, space, path),
    }),
    authz: entry({ id: Schema.NullOr(Schema.String) }, {
      modelToDependencies: model => ({ id: model.listing._tag === 'Ready' ? model.listing.folder.id : null }),
      dependenciesToStream: ({ id }) => id === null ? Stream.empty : authzStream(client, id),
    }),
    role: entry({ denied: Schema.Boolean }, {
      modelToDependencies: model => ({ denied: model.listing._tag === 'NoAccess' }),
      dependenciesToStream: ({ denied }) => denied ? membershipStream(client, flags.space, flags.member ?? false) : Stream.empty,
    }),
  }));

  const handle = Runtime.embed(Runtime.makeElement({
    Model, init: () => init({ space: flags.space, path: flags.path, locale: 'en', dialogId }), update, view: folderView, subscriptions,
    resources: Layer.mergeAll(
      Layer.succeed(QueryStore, QueryStore.of({ client: () => client })),
      Layer.succeed(NavigationEffect, NavigationEffect.of({ navigate: url => Effect.sync(() => { navigations.push(url); }) }))),
    container,
  }));

  return { container, navigations, dispose: () => { handle.dispose(); wrapper.remove(); } };
}


export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A fake server: one handler per `METHOD /url`. A request nobody planned for fails the test; `log` keeps every request in order. */
export function serve(handlers: Record<string, () => Response | Promise<Response>>) {
  const log: string[] = [];
  const bodies: Record<string, unknown> = {};

  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    log.push(key);

    if (typeof init?.body === 'string') bodies[key] = JSON.parse(init.body);
    const handler = handlers[key];

    if (!handler) throw new Error(`unplanned request ${key}`);

    return handler();
  });

  vi.stubGlobal('fetch', fetch);

  return { handlers, log, bodies, count: (key: string) => log.filter(entry => entry === key).length };
}
