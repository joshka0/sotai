import { Context, Effect } from 'effect';

export interface ToastNotice {
  text: string;
  tone: 'error' | 'info';
  href: string | null;
  label: string | null;
  /** A button on the toast, labelled `label`: runs once when pressed. A toast has a link or a button, not both. */
  onAction?: () => void;
}

export interface Invalidation {
  space: string | null;
  spaces: boolean;
}

export class NavigationEffect extends Context.Service<NavigationEffect, {
  navigate: (url: string) => Effect.Effect<void>;
}>()('sotai/fk/NavigationEffect') {}

export class TrashEffects extends Context.Service<TrashEffects, {
  toast: (notice: ToastNotice) => Effect.Effect<void>;
  invalidate: (value: Invalidation) => Effect.Effect<void>;
}>()('sotai/fk/TrashEffects') {}
