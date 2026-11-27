// The Tours page (`/s/<space>/tours`, ADR 0050): one tour per feature area, in the owner's order. A tour this space
// cannot carry stays listed, with why, and its start button is off. Starting one shows it in the tour panel.
import { type Html, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { Message } from './message';
import { type Model } from './model';
import { runningBuiltIn, tourCatalogue } from './tourHost';

export const toursView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const t = i18next.getFixedT(model.locale, 'app');
  const say = (key: string): string => String(t(key));
  const running = runningBuiltIn(model);

  return h.section([h.Key('tours-page'), h.Id('sotai-tours'), h.AriaLabelledBy('sotai-tours-title'), h.Class('mx-auto w-full max-w-2xl px-4 py-8')], [
    h.h1([h.Id('sotai-tours-title'), h.Class('text-2xl font-semibold')], [say('tours.title')]),
    h.p([h.Class('mt-2')], [say('tours.intro')]),
    h.ul([h.Class('mt-6 flex flex-col gap-3')], tourCatalogue(model).map(entry => {
      const reasonId = `sotai-tour-reason-${entry.id}`;
      const isRunning = running === entry.id;
      const described = entry.reason ? [h.AriaDescribedBy(reasonId)] : [];

      return h.li([h.Key(entry.id), h.DataAttribute('tour', entry.id), h.Class('flex flex-wrap items-center gap-3 rounded-lg bg-surface p-4')], [
        h.div([h.Class('min-w-0 flex-1')], [
          h.h2([h.Class('font-medium')], [say(`tours.${entry.id}.title`)]),
          h.p([h.Class('mt-1 text-sm')], [say(`tours.${entry.id}.about`)]),
          entry.reason ? h.p([h.Id(reasonId), h.Class('mt-1 text-sm text-muted')], [say(entry.reason)]) : null,
        ]),
        h.button([
          h.Type('button'),
          h.DataAttribute('tour-start', entry.id),
          h.Disabled(entry.reason !== null || isRunning),
          ...described,
          h.OnClick(Message.TourStarted({ generation: model.auth.generation, tour: entry.id })),
          h.Class('shrink-0 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground transition-[scale] duration-(--motion-quick) ease-enter active:scale-95 disabled:opacity-50'),
        ], [say(isRunning ? 'tours.running' : 'tours.start')]),
      ]);
    })),
  ]);
};

/** The welcome offer on a space home: start the welcome tour, or not now. It never starts a tour by itself. */
export const welcomeOfferView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const t = i18next.getFixedT(model.locale, 'app');
  const say = (key: string): string => String(t(key));

  return h.section([h.Key('welcome-offer'), h.Id('sotai-welcome-offer'), h.AriaLabel(say('tours.welcome.title')),
    h.Class('flex flex-wrap items-center gap-3 rounded-lg border border-accent/40 bg-surface p-3 text-sm animate-rise')], [
    h.p([h.Class('min-w-0 flex-1')], [say('tours.offer.text')]),
    h.button([h.Type('button'), h.DataAttribute('tour-start', 'welcome'),
      h.OnClick(Message.TourStarted({ generation: model.auth.generation, tour: 'welcome' })),
      h.Class('rounded-md bg-accent px-3 py-1.5 font-medium text-accent-foreground')], [say('tours.offer.start')]),
    h.button([h.Type('button'), h.Id('sotai-welcome-later'),
      h.OnClick(Message.WelcomeDismissed({ generation: model.auth.generation })),
      h.Class('text-muted underline-offset-2 hover:underline')], [say('tours.offer.later')]),
  ]);
};
