// Spike (malleable UI): the guided tour on screen. A panel says what to do now, and a ring travels to the
// control that does it. A style rule names that control by its `data-msg` mark and keeps it visible; the ring is
// the spotlight element (`spotlight.ts`), which measures the control itself, so this view measures nothing and the
// screen's own view stays as it is. The page never clicks: the person does each step. Motion uses the shared
// scale in `web/src/theme/motion.css`.
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { Spotlight, SPOTLIGHT_TAG } from './spotlight';
import { type Translate } from '../../errorText';
import { type TourState } from './tour.pure';

export type TourViewInput<M> = Readonly<{
  state: TourState<unknown>;
  /** The control of the current step (`highlightSelector`); null when the tour is not running. */
  selector: string | null;
  /** Why the current step cannot be done now (`stepAvailable`), or null. */
  away: string | null;
  t: Translate;
  onEnd: M;
}>;

/**
 * The current control, and the ring's pulse when it arrives there. A row's action buttons show only on hover,
 * so the rule also shows the control and the group that holds it. The ring dims the page around the control
 * (focus mode, operator choice 2026-11-17); the dim fades in once when the tour starts, not at every step.
 */
const ring = (selector: string): string => `
${selector} { opacity: 1 !important; }
*:has(> ${selector}) { opacity: 1 !important; }
${SPOTLIGHT_TAG} { box-shadow: 0 0 0 200vmax color-mix(in oklab, var(--color-scrim) 60%, transparent); }
@starting-style { ${SPOTLIGHT_TAG} { box-shadow: 0 0 0 200vmax transparent; } }
${SPOTLIGHT_TAG}[data-arrived] { animation: sotai-tour-pulse var(--motion-base) var(--ease-enter); }
@keyframes sotai-tour-pulse { from { outline-offset: 8px; outline-color: color-mix(in srgb, var(--color-accent) 30%, transparent); } }`;

/** The ring itself. It travels only after its first box (`data-placed`), so it never flies in from a corner. */
const spotlight = <M>(h: HtmlBuilder<M>, selector: string): Html => {
  const ring = Spotlight.withMessage(h);

  return ring([
  h.Key('tour-spotlight'),
  ring.Target(selector),
  h.Class('pointer-events-none fixed left-0 top-0 z-40 box-border rounded-md outline-3 outline-offset-2 outline-accent '
    + 'transition-[box-shadow] duration-(--motion-base) ease-enter '
    + 'data-placed:transition-[translate,width,height,box-shadow] data-placed:duration-(--motion-move) data-placed:ease-move'),
  ], []);
};

export const tourView = <M>(h: HtmlBuilder<M>, input: TourViewInput<M>): ReadonlyArray<Html | null> => {
  const { state, t } = input;

  if (state.status === 'cancelled') return [];
  const total = state.plan.steps.length;
  const step = state.status === 'running' ? state.plan.steps[state.at] : undefined;

  const progress = state.status === 'done' ? 1 : state.at / total;

  return [
    input.selector && state.status === 'running' ? h.style([h.Key('tour-ring')], [ring(input.selector)]) : null,
    input.selector && state.status === 'running' ? spotlight(h, input.selector) : null,
    h.section(
      [
        h.Key('tour-panel'),
        h.Id('agent-tour'),
        h.DataAttribute('agent-panel', 'tour'),
        h.Role('region'),
        h.AriaLabel(t('agentSurface.tour.title')),
        // Above the spotlight's dim, so the step stays readable.
        h.Class('relative z-50 rounded-lg border border-accent/40 bg-surface p-3 text-sm shadow-sm'),
      ],
      [
        h.div([h.Class('flex items-baseline justify-between gap-2')], [
          h.h2([h.Class('text-xs font-semibold uppercase tracking-wide text-accent')], [t('agentSurface.tour.title')]),
          step ? h.span([h.Id('agent-tour-step'), h.Class('text-xs text-muted')], [t('agentSurface.tour.step', { n: state.at + 1, total })]) : null,
        ]),
        h.p([h.Class('mt-1 font-medium')], [state.plan.question]),
        step
          ? h.p([h.Key(`tour-say-${state.at}`), h.Id('agent-tour-say'), h.Class('mt-2 animate-rise')], [step.say])
          : h.p([h.Key('tour-say-done'), h.Id('agent-tour-done'), h.Class('mt-2 animate-rise text-success')], [t('agentSurface.tour.done')]),
        step && step.type !== null ? h.p([h.Class('mt-1 font-mono text-xs')], [t('agentSurface.tour.type', { text: step.type })]) : null,
        step && input.away ? h.p([h.Id('agent-tour-away'), h.Class('mt-2 text-xs text-warning')], [t('agentSurface.tour.away', { reason: input.away })]) : null,
        step ? h.p([h.Class('mt-2 text-xs text-muted')], [t('agentSurface.tour.agentOnly')]) : null,
        h.div([h.AriaHidden(true), h.Class('mt-2 h-1 overflow-hidden rounded-full bg-border')], [
          h.div([h.Id('agent-tour-progress'), h.Class('h-full origin-left bg-accent transition-[scale] duration-(--motion-move) ease-move'),
            h.Style({ scale: `${progress} 1` })], []),
        ]),
        h.div([h.Class('mt-2 flex justify-end')], [
          h.button(
            [
              h.Type('button'),
              h.Id('agent-tour-end'),
              h.DataAttribute('agent-action', 'endTour'),
              h.OnClick(input.onEnd),
              h.Class('text-xs text-muted underline-offset-2 hover:underline'),
            ],
            [t('agentSurface.tour.end')],
          ),
        ]),
      ],
    ),
  ];
};
