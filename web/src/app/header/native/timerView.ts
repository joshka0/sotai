import { type Html, type HtmlBuilder } from 'foldkit/html';
import { clickAndMark, typingMark } from './agentMarks';
import { defineView } from 'foldkit/submodel';
import { icon } from '../../sidebar/page/icons';
import { translate, type T } from '../../sidebar/page/viewTypes';
import { TIMER_PRESET_MINUTES, URGENT_MS, formatClock, msLeft, phaseOf } from '../../timer/timerMath';
import { TimerPanel } from './bellMount';
import { Message } from './message';
import { type Model } from './model';
import { liveTimer, TIMER_TRIGGER } from './timerUpdate';

type H = HtmlBuilder<Message>;

const BUTTON = 'inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-50';

const FIELD = 'w-full rounded-md border border-border bg-surface px-2 py-1 text-sm tabular-nums text-foreground';

const digits = (h: H, t: T, label: string, field: 'minutes' | 'seconds', value: string): Html => h.label([h.Class('flex min-w-0 flex-1 flex-col gap-0.5 text-[11px] text-muted')], [
  label,
  h.input([h.Type('text'), h.Attribute('inputmode', 'numeric'), h.Attribute('autocomplete', 'off'), h.Placeholder('0'), h.Value(value),
    h.OnInput(next => Message.ChangedCustom({ field, value: next })), typingMark(h, 'ChangedCustom'), h.Class(FIELD)]),
]);

/** The start panel: presets, and a custom length in minutes and seconds. Zero, empty and too long show a message and send nothing. */
const startPanel = (h: H, t: T, model: Model): ReadonlyArray<Html> => {
  const timer = model.timer;

  return [
    h.p([h.Class('text-xs text-muted')], [model.context.timer?.pageId ? t('timer.sharedPage') : t('timer.sharedSpace')]),
    h.div([h.Class('grid grid-cols-4 gap-1.5'), h.Role('group'), h.AriaLabel(t('timer.presets'))], TIMER_PRESET_MINUTES.map(minutes => h.button([
      h.Key(String(minutes)), h.Type('button'), h.Disabled(timer.acting), ...clickAndMark(h, Message.PickedPreset({ minutes })),
      h.Class('rounded-md border border-border px-1 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-50'),
    ], [t('timer.minutesShort', { count: minutes })]))),
    h.form([h.Class('flex flex-col gap-1.5'), h.OnSubmit(Message.StartedCustom())], [
      h.span([h.Class('text-xs font-medium text-muted')], [t('timer.custom')]),
      h.div([h.Class('flex items-end gap-1.5')], [
        digits(h, t, t('timer.minutes'), 'minutes', timer.customMinutes), digits(h, t, t('timer.seconds'), 'seconds', timer.customSeconds),
        h.button([h.Type('submit'), h.Disabled(timer.acting), h.Class('rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground disabled:opacity-50')], [t('timer.start')]),
      ]),
      ...(timer.invalid ? [h.span([h.Role('alert'), h.Class('text-xs text-danger')], [t('timer.invalid')])] : []),
    ]),
  ];
};

const control = (h: H, label: string, action: 'pause' | 'resume' | 'add' | 'reset', disabled: boolean, glyph: 'pause' | 'play' | 'reset' | null): Html => h.button([
  h.Key(action), h.Type('button'), h.Disabled(disabled), ...clickAndMark(h, Message.TimerAction({ action })), h.Class(BUTTON),
], [...(glyph ? [icon(h, glyph, 'size-3.5')] : []), label]);

/** The page timer: absent for a person who cannot control it until one runs, then a countdown pill with a panel. */
export const timerView = defineView<Model, Message, { locale: string }>((model, { locale }, h: H): Html => {
  const t = translate(locale);
  const timer = model.timer;
  const data = timer.data;
  const live = liveTimer(timer);
  const canControl = data?.canControl ?? false;

  if (!data || (!live && !canControl)) return h.span([h.Key('timer-idle')], []);
  const offset = data.offsetMs;
  const phase = live ? phaseOf(live, timer.now, offset) : null;
  const left = live ? Math.max(0, msLeft(live, timer.now, offset)) : 0;
  const clock = formatClock(left);
  const urgent = phase === 'running' && left <= URGENT_MS;
  const pageId = model.context.timer?.pageId;
  const label = !live ? t('timer.button') : phase === 'finished' ? t('timer.pillFinished') : phase === 'paused' ? t('timer.pillPaused', { time: clock }) : t('timer.pill', { time: clock });

  const tone = phase === 'finished'
    ? (timer.flashing ? 'animate-pulse border-danger bg-danger text-danger-foreground' : 'border-danger bg-danger-muted text-danger')
    : urgent ? 'animate-pulse border-danger bg-danger-muted text-danger'
      : phase === 'paused' ? 'border-warning bg-warning-muted text-warning' : 'border-accent bg-accent-muted text-accent';

  return h.div([h.Key('timer'), h.Class('relative shrink-0'), h.DataAttribute('page-timer', '')], [
    h.button([
      h.Id(TIMER_TRIGGER), h.Type('button'), h.AriaLabel(label), h.Title(live ? label : pageId ? t('timer.buttonTitle') : t('timer.buttonTitleSpace')), h.AriaHasPopup('true'), h.AriaExpanded(timer.open),
      ...clickAndMark(h, Message.TimerToggled()),
      h.Class(live ? `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums max-md:min-h-10 ${tone}`
        : 'inline-flex items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10'),
    ], live ? [
      timer.audioLocked && !timer.muted && phase !== 'finished' ? icon(h, 'volumeOff', 'size-3') : icon(h, 'timer', 'size-3 max-sm:hidden'),
      h.span([h.Role('timer')], [clock]),
    ] : [icon(h, 'timer', 'size-[17px]')]),
    ...(timer.open ? [h.div([
      h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('timer.title')), h.Style({ visibility: 'hidden' }), h.OnMount(TimerPanel({ buttonId: TIMER_TRIGGER })),
      h.Class('absolute z-[80] w-[min(18rem,calc(100vw-1rem))] rounded-lg border border-border bg-surface p-3 text-sm text-foreground shadow-lg'),
    ], [
      h.div([h.Class('flex flex-col gap-2.5')], live ? [
        h.div([h.Class('flex items-baseline justify-between gap-2')], [
          h.span([h.Class(`text-3xl font-semibold tabular-nums ${phase === 'finished' || urgent ? 'text-danger' : ''}`)], [clock]),
          h.span([h.Class('text-xs text-muted')], [phase === 'finished' ? t('timer.finished') : phase === 'paused' ? t('timer.paused', { time: clock }) : '']),
        ]),
        h.p([h.Class('text-xs text-muted')], [t('timer.startedBy', { name: live.startedByName })]),
        ...(canControl ? [h.div([h.Class('flex flex-wrap gap-1.5')], [
          ...(phase === 'running' ? [control(h, t('timer.pause'), 'pause', timer.acting, 'pause')] : []),
          ...(phase === 'paused' ? [control(h, t('timer.resume'), 'resume', timer.acting, 'play')] : []),
          control(h, t('timer.addMinute'), 'add', timer.acting, null), control(h, t('timer.reset'), 'reset', timer.acting, 'reset'),
        ])] : []),
      ] : startPanel(h, t, model)),
      h.div([h.Class('mt-3 flex flex-col gap-1.5 border-t border-border pt-2.5')], [
        h.label([h.Class('flex items-center gap-2 text-sm')], [
          h.input([h.Type('checkbox'), h.Checked(!timer.muted), h.OnChange(() => Message.ToggledMuted())]),
          icon(h, timer.muted ? 'volumeOff' : 'volume', 'size-[13px]'), t('timer.muteLabel'),
        ]),
        ...(timer.audioLocked && !timer.muted ? [h.div([h.Class('flex items-center justify-between gap-2 text-xs text-warning')], [
          h.span([], [t('timer.soundLocked')]),
          h.button([h.Type('button'), h.OnClick(Message.EnabledSound()), h.Class('shrink-0 rounded-md border border-warning px-2 py-1 font-medium hover:bg-warning-muted')], [t('timer.enableSound')]),
        ])] : []),
      ]),
    ])] : []),
  ]);
});

