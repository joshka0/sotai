import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Port, Runtime, Subscription } from 'foldkit';
import { Message, Model } from './model';
import { init, update } from './update';
import { integrationChecksView } from './view';

/**
 * Hosts the native Integration checks section (ADR 0042) inside the React Access page, until that page is ported.
 * It draws nothing itself: the Foldkit runtime owns a child element that React never renders into.
 */
export function IntegrationChecksHost() {
  const { i18n } = useTranslation('app');
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const hostRef = useRef<HTMLDivElement>(null);
  const send = useRef<((message: Message) => void) | null>(null);
  // The runtime refuses a container without an id (it keys Model preservation on it) and then draws and reads nothing.
  const containerId = `integration-checks-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  useEffect(() => {
    const host = hostRef.current;

    if (!host) return;
    const container = document.createElement('div');
    container.id = containerId;
    host.appendChild(container);
    const inbound = Port.inbound(Message);

    const handle = Runtime.embed(Runtime.makeElement({
      Model,
      init: () => init(localeRef.current),
      update,
      view: (model, h) => integrationChecksView(model, (key, values) => String(i18next.getFixedT(model.locale, 'app')(key, values)), h),
      subscriptions: Subscription.make<Model, Message>()(() => ({ input: Port.subscriptionEntry(inbound, value => value) })),
      ports: { inbound: { message: inbound } },
      container,
    }));

    send.current = message => handle.ports.message.send(message);

    return () => { send.current = null; handle.dispose(); container.remove(); };
  }, [containerId]);

  useEffect(() => { send.current?.(Message.ChangedLocale({ locale })); }, [locale]);

  return <div ref={hostRef} />;
}
