import { IslandBridge } from './bridge';
import { SessionResources } from '../session/resources';
import type { Model } from './model';
import { update } from './update';
import { makeView } from './view';

const documentView = makeView(new IslandBridge(), new SessionResources(() => {}), 'acceptance');

export const rootScene = { update, view: (model: Model, h: Parameters<typeof documentView>[1]) => documentView(model, h).body };
