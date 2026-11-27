// Hosts the native quick switcher the way the root does, without the React shell, for the browser acceptance script
// (switcher.mjs). Configuration comes from the address: ?space=demo&memberships={"demo":"editor"}&locale=en.
// The root's side is replaced by recording: what the switcher asked of the root (`outs`), toasts and navigations
// are kept in window arrays and shown in readouts. Dev only, not a build input.
import { Effect, Layer, Schema } from 'effect';
import { Command, Runtime } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineMessageUnion } from 'foldkit/message';
import i18next from 'i18next';
import { initI18n } from '../../../../i18n';
import '../../../../styles.css';
import { switcherLayer } from '../../../switcher/page/command';
import { Message as SwitcherMessage } from '../../../switcher/page/message';
import { Model as SwitcherModel } from '../../../switcher/page/model';
import { init as initSwitcher, update as updateSwitcher } from '../../../switcher/page/update';
import { view as switcherView } from '../../../switcher/page/view';
import { OfflineUnsupportedError } from '../../../offline/createPage';
import { NavigationEffect, TrashEffects } from '../../uiEffects';

const Message = defineMessageUnion({
  Open: { query: Schema.String },
  Close: {},
  Got: { message: SwitcherMessage },
});

type Message = typeof Message.Type;

const Model = Schema.Struct({ opened: Schema.Number, switcher: Schema.NullOr(SwitcherModel), outs: Schema.Array(Schema.String) });

type Model = typeof Model.Type;

const params = new URLSearchParams(window.location.search);

const config = {
  space: params.get('space') ?? 'demo',
  memberships: JSON.parse(params.get('memberships') ?? '{}') as Record<string, string>,
  locale: params.get('locale') ?? 'en',
};

type Probe = { toasts: unknown[]; navigations: string[]; createRequests: unknown[]; createMode: 'ok' | 'local' | 'offline' | 'fail' };

const probe = Object.assign(window, { __probe: { toasts: [], navigations: [], createRequests: [], createMode: 'ok' } as Probe }).__probe;

const lifted = (commands: ReadonlyArray<Command.Command<SwitcherMessage>> | undefined) =>
  Command.mapMessages(commands ?? [], (message: SwitcherMessage): Message => Message.Got({ message }));

type Result = Readonly<{ model: Model; commands?: ReadonlyArray<Command.Command<Message>> }>;

const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'Open': {
      const result = initSwitcher({ id: `host-switcher-${model.opened + 1}`, space: config.space, subject: 'owner', memberships: config.memberships, locale: config.locale, query: message.query });

      return { model: { ...model, opened: model.opened + 1, switcher: result.model, outs: [] }, commands: lifted(result.commands as never) };
    }

    case 'Close': return { model };
    case 'Got': {
      if (!model.switcher) return { model };
      const result = updateSwitcher(model.switcher, message.message);
      const out = result.outMessage;
      const outs = out ? [...model.outs, out._tag === 'OpenOverlay' ? `OpenOverlay:${out.overlay}:${out.query}` : out._tag] : model.outs;

      return { model: { ...model, switcher: result.model, outs }, commands: lifted(result.commands as never) };
    }
  }
};

const view = (model: Model, h: HtmlBuilder<Message>): Html => h.div([h.Class('p-4')], [
  h.button([h.Type('button'), h.Id('open'), h.OnClick(Message.Open({ query: '' }))], ['Open switcher']),
  h.button([h.Type('button'), h.Id('open-tag'), h.OnClick(Message.Open({ query: 'tag:runbook' }))], ['Open with a tag']),
  h.p([], ['outs: ', h.output([h.DataAttribute('readout', 'outs')], [model.outs.join(',')])]),
  model.switcher ? h.submodel({
    slotId: 'host-switcher', view: switcherView, model: model.switcher,
    viewInputs: { t: (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT(config.locale, 'app')(key, values)) },
    toParentMessage: (message: SwitcherMessage): Message => Message.Got({ message }),
  }) : null,
]);

await initI18n();

await i18next.changeLanguage(config.locale);

const resources = Layer.mergeAll(
  switcherLayer({
    createPage: input => Effect.suspend(() => {
      probe.createRequests.push(input);

      if (probe.createMode === 'offline') return Effect.fail(new OfflineUnsupportedError(input.kind));

      if (probe.createMode === 'fail') return Effect.fail(new Error('create failed'));

      return Effect.succeed({ url: `/s/${input.space}/p/created`, local: probe.createMode === 'local' });
    }),
  }),
  Layer.succeed(TrashEffects, TrashEffects.of({ toast: notice => Effect.sync(() => { probe.toasts.push(notice); }), invalidate: () => Effect.void })),
  Layer.succeed(NavigationEffect, NavigationEffect.of({ navigate: url => Effect.sync(() => { probe.navigations.push(url); }) })),
);

Runtime.embed(Runtime.makeElement({
  Model, init: () => ({ model: { opened: 0, switcher: null, outs: [] } }), update, view, resources, container: document.getElementById('foldkit-mount')!,
}));
