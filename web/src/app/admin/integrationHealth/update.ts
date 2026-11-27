import type { Update } from 'foldkit';
import { LoadIntegrationHealth } from './command';
import { Message, type Model } from './model';

type Result = Update.Return<Model, Message>;

/** The section reads once when it opens; the caller is an instance admin (the Access page is admin-only). */
export const init = (locale: string): Result => ({ model: { locale, health: { _tag: 'Loading' } }, commands: [LoadIntegrationHealth({})] });

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  Loaded: ({ health }) => ({ model: { ...model, health: { _tag: 'Ready', health } } }),
  Failed: () => ({ model: { ...model, health: { _tag: 'Failed' } } }),
  ChangedLocale: ({ locale }) => ({ model: { ...model, locale } }),
});
