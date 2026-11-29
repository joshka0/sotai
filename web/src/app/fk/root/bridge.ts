import { Effect, Schema } from 'effect';
import { Message as BoardMessage } from '../../../diagrams/native/model';
import { BoardPort } from '../../../diagrams/native/port';
import { Dom } from 'foldkit';
import { defineTaggedUnion } from 'foldkit/schema';
import { flushSync } from 'react-dom';
import { Location, NavigationRequest } from './location';
import { AppRoute } from './routes';
import type { Invalidation, ToastNotice } from '../uiEffects';
import { Model as SessionModel } from '../session/model';
import { Message as SessionMessage } from '../session/message';
import { Message as ShellMessage, Model as ShellModel } from '../shell/model';
import { shellSpace } from '../shell/route';
import { localBoardPermission } from './boardPermission';
import { PlanInput } from '../agentSurface/tour.pure';
import type { Child } from './model';

export const InviteOrigin = Schema.Struct({
  generation: Schema.Number, phase: Schema.String, lifetime: Schema.Number, userId: Schema.String,
});

export type InviteOrigin = typeof InviteOrigin.Type;

export function matchesInvite(current: { auth: typeof SessionModel.Type; routeLifetime: number; route: { _tag: string } }, origin: InviteOrigin): boolean {
  if (current.route._tag !== 'Invite' || current.routeLifetime !== origin.lifetime) return false;
  const phase = current.auth.phase;

  if (origin.phase === 'Authenticated') {
    return current.auth.generation === origin.generation && phase._tag === 'Authenticated' && phase.state.user.id === origin.userId;
  }

  if (origin.phase !== 'Guest' && origin.phase !== 'Failed') return false;

  if (current.auth.generation === origin.generation) return phase._tag === 'Guest' || phase._tag === 'Failed' || phase._tag === 'Checking';

  return current.auth.generation === origin.generation + 1 && phase._tag === 'Authenticated' && phase.state.user.id === origin.userId;
}

export const BridgeEvent = defineTaggedUnion({
  Ready: {},
  Navigation: { request: NavigationRequest, lifetime: Schema.Number },
  NativeNavigation: { lifetime: Schema.Number, url: Schema.String },
  Session: { message: SessionMessage },
  InviteAccepted: { origin: InviteOrigin, url: Schema.String },
  LocaleChanged: { locale: Schema.String, language: Schema.String },
  SiteLanguageChanged: { routeLifetime: Schema.Number, language: Schema.NullOr(Schema.String) },
  ThemeChanged: { name: Schema.String, logo: Schema.String, darkLogo: Schema.NullOr(Schema.String) },
  NativeBoard: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number, message: BoardMessage },
  NativeBoardLink: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number, url: Schema.String },
  TitleChanged: { routeLifetime: Schema.Number, title: Schema.String },
  Shell: { generation: Schema.Number, routeLifetime: Schema.Number, message: ShellMessage },
  /** Spike (malleable UI): a call of the in-page agent surface. `update` admits it again against the model it meets. */
  Agent: { generation: Schema.Number, lifetime: Schema.Number, name: Schema.String, args: Schema.Json },
  /** Spike (malleable UI): the page agent wrote a secret field; only that it is filled reaches the app, never the value. */
  AgentSecretFilled: { generation: Schema.Number, lifetime: Schema.Number, name: Schema.String },
  /** Spike (malleable UI): a tour plan the page agent checked against this screen. Checked again by `update`. */
  AgentTour: { generation: Schema.Number, lifetime: Schema.Number, plan: PlanInput },
  /** Spike (malleable UI): Cmd-Z, Cmd-Shift-Z (`redo`) or Cmd-Alt-Z (`agent`: undo what the agent did), outside text fields. */
  AgentUndo: { generation: Schema.Number, redo: Schema.Boolean, agent: Schema.Boolean },
});

export type BridgeEvent = typeof BridgeEvent.Type;

export const IslandInputs = Schema.Struct({
  revision: Schema.Number,
  branch: Schema.Number,
  routeLifetime: Schema.Number,
  route: AppRoute,
  location: Location,
  locale: Schema.String,
  /** The root page of `/s/:space`, found by the native screen: the island draws that page. */
  home: Schema.NullOr(Schema.String),
  auth: SessionModel,
  shell: ShellModel,
  subject: Schema.NullOr(Schema.String),
  isAdmin: Schema.NullOr(Schema.Boolean),
  reporter: Schema.NullOr(Schema.Number),
});

export type IslandInputs = typeof IslandInputs.Type;

export type ShellSlot = 'assistant' | 'properties' | 'content' | 'history';

export type ShellTargets = Record<ShellSlot, HTMLElement | null>;

const emptyShellTargets = (): ShellTargets => ({ assistant: null, properties: null, content: null, history: null });

export interface IslandSnapshot {
  inputs: IslandInputs | null;
  target: HTMLElement | null;
  shellTargets: ShellTargets;
  retiredGeneration: number | null;
}

export class IslandBridge {
  private snapshot: IslandSnapshot = { inputs: null, target: null, shellTargets: emptyShellTargets(), retiredGeneration: null };
  private listeners = new Set<() => void>();
  private sender: ((event: BridgeEvent) => void) | null = null;
  private pending: BridgeEvent[] = [];
  private slotLease = 0;
  private nativeLease = 0;
  private shellLease = 0;
  private shellFrameLease = 0;
  private shellFrame: { element: HTMLElement; generation: number; lifetime: number; lease: number } | null = null;
  private shellLeases = new Map<ShellSlot, number>();
  private resizeLease = 0;
  private cancelDrag: (() => void) | null = null;
  private nativeTarget: { element: HTMLElement; lifetime: number; branch: number; reporter: number; pathname: string } | null = null;
  private effects: { toast: (notice: ToastNotice) => void; invalidate: (value: Invalidation) => void; invalidatePage: (pageId: string, space: string) => void } | null = null;
  private effectsLease = 0;
  private current: { revision: number; branch: number; location: typeof Location.Type; auth: typeof SessionModel.Type; routeLifetime: number; route: typeof AppRoute.Type; shell: typeof ShellModel.Type; child: typeof Child.Type } | null = null;
  private beforeNavigation: ((pathname: string) => void) | null = null;
  private withdrawnReporters = new Set<string>();
  private retired = 0;
  private scopes = new Map<number, { controller: AbortController; branch: number; reporter: number; pathname: string }>();
  readonly board = new BoardPort(lease => {
    const current = this.current;

    if (!current || !this.isRouteCurrent(lease.generation, 'Authenticated', lease.lifetime) || !this.isCurrent(lease.lifetime) ||
        current.child._tag !== 'NativeBoard' || current.child.lifetime !== lease.lifetime || current.child.model.attempt !== lease.attempt) return null;
    const board = current.child.model;

    if (board.page?.source !== 'local') return board;
    const permission = localBoardPermission(current, board.space);

    return permission === 'edit' ? board : { ...board, mode: 'view', gesture: null, page: { ...board.page, permission } };
  });

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): IslandSnapshot => this.snapshot;

  private changed(snapshot: IslandSnapshot): void {
    this.snapshot = snapshot;

    for (const listener of this.listeners) listener();
  }

  bind(sender: (event: BridgeEvent) => void): void {
    this.sender = sender;

    for (const event of this.pending.splice(0)) sender(event);
    sender(BridgeEvent.Ready());
  }

  send(event: BridgeEvent): void {
    if (this.sender) this.sender(event);
    else this.pending.push(event);
  }

  publish(inputs: IslandInputs): void {
    if ((this.current && inputs.revision < this.current.revision) ||
        (this.snapshot.inputs && inputs.revision < this.snapshot.inputs.revision)) return;
    this.changed({ ...this.snapshot, inputs });
    this.revealShellFrame();
  }

  observe(inputs: { revision: number; branch: number; location: typeof Location.Type; auth: typeof SessionModel.Type; routeLifetime: number; route: typeof AppRoute.Type; shell: typeof ShellModel.Type; child: typeof Child.Type }): void {
    const routeChanged = this.current !== null && this.current.routeLifetime !== inputs.routeLifetime;
    this.current = inputs;

    if (routeChanged) this.changed({ ...this.snapshot });
  }

  isSessionCurrent(generation: number, phase: string): boolean {
    return this.current?.auth.generation === generation && this.current.auth.phase._tag === phase &&
      !(phase === 'Authenticated' && this.snapshot.retiredGeneration === generation);
  }

  isRecoveryCurrent(generation: number, phase: string, recovery: 'retry' | 'volatile' | 'uncertain' | 'reload'): boolean {
    if (!this.isSessionCurrent(generation, phase)) return false;
    const current = this.current?.auth.phase;

    return (current?._tag === 'Retiring' && current.failed && current.recovery === recovery) ||
      (current?._tag === 'PreviousReleaseFailed' && current.recovery === recovery);
  }

  inviteGeneration(origin: InviteOrigin): number | null {
    const current = this.current;

    if (!current || !matchesInvite(current, origin)) return null;
    const generation = current.auth.generation;

    return current.auth.phase._tag === 'Authenticated' && this.snapshot.retiredGeneration === generation ? null : generation;
  }

  isRouteCurrent(generation: number, phase: string, lifetime: number): boolean {
    return this.isSessionCurrent(generation, phase) && this.current?.routeLifetime === lifetime;
  }

  isShellCurrent(generation: number, lifetime: number): boolean {
    return this.isSessionCurrent(generation, 'Authenticated') && !!this.current &&
      this.current.shell.lifetime === lifetime && shellSpace(this.current.route) !== null;
  }

  shellRouteLifetime(generation: number, lifetime: number): number | null {
    return this.isShellCurrent(generation, lifetime) ? this.current?.routeLifetime ?? null : null;
  }

  isRenameCurrent(generation: number, lifetime: number, sequence: number): boolean {
    return this.isRouteCurrent(generation, 'Authenticated', lifetime) && this.current?.shell.rename.sequence === sequence;
  }

  isOfflineCurrent(generation: number): boolean {
    return this.isSessionCurrent(generation, 'Authenticated') && !!this.current &&
      ['SpaceHome', 'Page', 'NativeBoard', 'Folder', 'Graph', 'SpaceSettings', 'Tours'].includes(this.current.route._tag);
  }

  attach(target: HTMLElement): () => void {
    const lease = ++this.slotLease;
    this.changed({ ...this.snapshot, target });

    return () => {
      if (lease === this.slotLease) this.changed({ ...this.snapshot, target: null });
    };
  }

  private revealShellFrame(): void {
    const frame = this.shellFrame;
    const inputs = this.snapshot.inputs;

    if (frame && inputs?.auth.phase._tag === 'Authenticated' && inputs.auth.generation === frame.generation &&
        inputs.shell.lifetime === frame.lifetime && this.isShellCurrent(frame.generation, frame.lifetime)) {
      frame.element.hidden = false;
    }
  }

  attachShellFrame(element: HTMLElement, generation: number, lifetime: number): () => void {
    if (!this.isShellCurrent(generation, lifetime)) {
      if (this.shellFrame?.element !== element) element.hidden = true;

      return () => {};
    }

    const previous = this.shellFrame;

    if (previous && previous.element !== element) previous.element.hidden = true;
    const lease = ++this.shellFrameLease;
    this.shellFrame = { element, generation, lifetime, lease };
    element.hidden = true;
    this.revealShellFrame();

    return () => {
      if (this.shellFrame?.lease === lease) this.shellFrame = null;
      else if (this.shellFrame?.element === element) return;
      element.hidden = true;
    };
  }

  attachShellSlot(slot: ShellSlot, element: HTMLElement, generation: number, lifetime: number, routeLifetime: number | null): () => void {
    if (!this.isShellCurrent(generation, lifetime) || (routeLifetime !== null && !this.isRouteCurrent(generation, 'Authenticated', routeLifetime))) {
      element.hidden = true;

      return () => {};
    }

    const lease = ++this.shellLease;
    this.shellLeases.set(slot, lease);
    this.changed({ ...this.snapshot, shellTargets: { ...this.snapshot.shellTargets, [slot]: element } });

    return () => {
      if (this.shellLeases.get(slot) !== lease) return;
      this.shellLeases.delete(slot);
      this.changed({ ...this.snapshot, shellTargets: { ...this.snapshot.shellTargets, [slot]: null } });
    };
  }

  registerResize(cancel: () => void): () => void {
    const lease = ++this.resizeLease;
    this.cancelDrag?.();
    this.cancelDrag = cancel;

    return () => { if (lease === this.resizeLease) this.cancelDrag = null; };
  }

  cancelResize(): void { this.cancelDrag?.(); }

  attachNative(element: HTMLElement, lifetime: number, branch: number, reporter: number, pathname: string): () => void {
    if (lifetime <= this.retired || this.withdrawnReporters.has(`${branch}:${reporter}`) ||
        window.location.pathname !== pathname || (this.nativeTarget && this.nativeTarget.lifetime > lifetime)) {
      element.hidden = true;
      this.retire(lifetime);

      return () => {};
    }

    const lease = ++this.nativeLease;
    const target = { element, lifetime, branch, reporter, pathname };
    this.nativeTarget = target;
    element.hidden = false;

    return () => {
      this.endNative(target);

      if (lease === this.nativeLease) this.nativeTarget = null;
    };
  }

  private endNative(target: { element: HTMLElement; lifetime: number }): void {
    target.element.hidden = true;
    this.retire(target.lifetime);

    for (const dialog of target.element.querySelectorAll('dialog')) {
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }

      if (dialog.id) Effect.runSync(Dom.releaseDialogResources(dialog.id));
    }
  }

  prepareNavigation(pathname: string): void {
    if (pathname !== window.location.pathname) this.cancelResize();
    this.beforeNavigation?.(pathname);
    const target = this.nativeTarget;

    if (target && target.pathname !== pathname) this.endNative(target);

    for (const [lifetime, scope] of this.scopes) {
      if (scope.pathname !== pathname) this.retire(lifetime);
    }
  }

  onBeforeNavigation(callback: (pathname: string) => void): void { this.beforeNavigation = callback; }

  withdrawIdentity(reporter: number): void {
    const isCurrent = this.current?.auth.generation === reporter;

    if (this.shellFrame?.generation === reporter) {
      this.shellFrame.element.hidden = true;
      this.shellFrame = null;
    }

    if (isCurrent) {
      this.cancelResize();
      this.shellLeases.clear();
    }

    for (const [lifetime, scope] of this.scopes) {
      if (scope.reporter === reporter) {
        this.withdrawnReporters.add(`${scope.branch}:${reporter}`);
        this.retire(lifetime);
      }
    }

    const target = this.nativeTarget;

    if (target && target.reporter === reporter) {
      this.withdrawnReporters.add(`${target.branch}:${reporter}`);
      this.endNative(target);
    }

    flushSync(() => this.changed({ ...this.snapshot, retiredGeneration: isCurrent ? reporter : this.snapshot.retiredGeneration,
      shellTargets: isCurrent ? emptyShellTargets() : this.snapshot.shellTargets }));
  }

  registerEffects(effects: { toast: (notice: ToastNotice) => void; invalidate: (value: Invalidation) => void; invalidatePage: (pageId: string, space: string) => void }): () => void {
    const lease = ++this.effectsLease;
    this.effects = effects;

    return () => { if (lease === this.effectsLease) this.effects = null; };
  }

  toast(notice: ToastNotice): void { this.effects?.toast(notice); }
  invalidate(value: Invalidation): void { this.effects?.invalidate(value); }
  invalidatePage(pageId: string, space: string): void { this.effects?.invalidatePage(pageId, space); }

  signal(lifetime: number, branch: number, reporter: number, pathname: string): AbortSignal {
    if (!reporter || lifetime <= this.retired || this.withdrawnReporters.has(`${branch}:${reporter}`) ||
        window.location.pathname !== pathname) return AbortSignal.abort();
    let scope = this.scopes.get(lifetime);

    if (scope && (scope.branch !== branch || scope.reporter !== reporter || scope.pathname !== pathname)) return AbortSignal.abort();

    if (!scope) {
      scope = { controller: new AbortController(), branch, reporter, pathname };
      this.scopes.set(lifetime, scope);
    }

    return scope.controller.signal;
  }

  routeSignal(lifetime: number): AbortSignal {
    const current = this.current;

    return current && this.isCurrent(lifetime)
      ? this.signal(lifetime, current.branch, current.auth.generation, current.location.pathname) : AbortSignal.abort();
  }

  isCurrent(lifetime: number): boolean {
    if (lifetime <= this.retired) return false;
    const scope = this.scopes.get(lifetime);

    if (scope) return !scope.controller.signal.aborted && window.location.pathname === scope.pathname &&
      !this.withdrawnReporters.has(`${scope.branch}:${scope.reporter}`);

    return !!this.current && this.current.routeLifetime === lifetime &&
      this.isSessionCurrent(this.current.auth.generation, this.current.auth.phase._tag);
  }

  retire(lifetime: number): void {
    this.retired = Math.max(this.retired, lifetime);

    for (const [key, scope] of this.scopes) {
      if (key <= this.retired) { scope.controller.abort(); this.scopes.delete(key); }
    }
  }

  dispose(): void {
    this.board.close();
    this.cancelResize();

    if (this.shellFrame) this.shellFrame.element.hidden = true;
    this.shellFrame = null;

    if (this.nativeTarget) this.endNative(this.nativeTarget);

    for (const scope of this.scopes.values()) scope.controller.abort();
    this.scopes.clear();
    this.listeners.clear();
    this.pending = [];
    this.withdrawnReporters.clear();
    this.sender = null;
    this.beforeNavigation = null;
    this.current = null;
    this.nativeTarget = null;
    this.shellLeases.clear();
    this.cancelDrag = null;
    this.effects = null;
  }
}
