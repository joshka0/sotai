import { Context } from 'effect';
import { IslandBridge } from './bridge';

export class RootBridge extends Context.Service<RootBridge, IslandBridge>()('sotai/fk/RootBridge') {}
