// Where the root draws the guided tour (ADR 0050): a row of its own under the screen's content, for every signed-in
// person. The ring and the dim come with it (`tourView.ts`).
import { type Html, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { stepPlace } from '../agentSurface/tours.pure';
import { tourView } from '../agentSurface/tourView';
import { Message } from './message';
import { type Model } from './model';
import { tourOf, tourScreens, welcomeOffered } from './tourHost';
import { welcomeOfferView } from './toursView';

/** The running tour; else, on a first visit to a space home, the welcome offer. */
export const tourPanel = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  const tour = tourOf(model);

  if (!tour || tour.state.status === 'cancelled')
    return welcomeOffered(model) ? h.div([h.Key('tour-row'), h.Class('shrink-0 border-t border-border px-4 py-2')], [welcomeOfferView(model, h)]) : null;
  const t = i18next.getFixedT(model.locale, 'app');
  const place = stepPlace(tourScreens(model), tour);

  return h.div([h.Key('tour-row'), h.Class('shrink-0 border-t border-border px-4 py-2')], [...tourView(h, {
    state: tour.state, selector: place.selector, away: place.away,
    t: (key, values) => String(t(key, values)),
    onEnd: Message.TourEnded({ generation: model.auth.generation }),
  })]);
};
