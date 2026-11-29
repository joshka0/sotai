import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import { requestReportProblem } from '../../feedback/reportProblem';
import type { IslandBridge } from './bridge';
import { Message } from './message';

export const createBoardHelpMount = (bridge: IslandBridge) => Mount.define('NativeBoardHelp', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt }) => Effect.gen(function* () {
    if (!(element instanceof HTMLDetailsElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const board = element.closest('[data-native-board]');
      const summary = element.querySelector('summary');
      const report = element.querySelector<HTMLButtonElement>('[data-board-help-report]');
      const signal = bridge.routeSignal(lifetime);
      let mounted = true;
      const current = () => mounted && !signal.aborted && element.isConnected && bridge.board.isCurrent({ generation, lifetime, attempt });

      const keydown = (event: Event) => {
        if (!(event instanceof KeyboardEvent) || !current() || event.defaultPrevented || event.isComposing) return;

        if (element.open && event.key === 'Escape' && event.target instanceof Node && element.contains(event.target)) {
          event.preventDefault(); event.stopPropagation(); element.open = false; summary?.focus();
        } else if (event.key === '?' && !event.altKey && !event.ctrlKey && !event.metaKey &&
          event.target instanceof HTMLCanvasElement && board?.contains(event.target)) {
          event.preventDefault(); element.open = true; summary?.focus();
        }
      };

      const click = () => {
        if (!current() || !element.open || element.ownerDocument.documentElement.dataset.sotaiReport !== 'on') return;
        element.open = false;
        summary?.focus();

        if (!requestReportProblem() && current()) { element.open = true; report?.focus(); }
      };

      const stop = () => { mounted = false; element.open = false; };

      board?.addEventListener('keydown', keydown);
      report?.addEventListener('click', click);
      signal.addEventListener('abort', stop, { once: true });

      if (signal.aborted) stop();

      return () => {
        stop(); signal.removeEventListener('abort', stop);
        board?.removeEventListener('keydown', keydown);
        report?.removeEventListener('click', click);
      };
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
