import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Port, Runtime, Subscription } from 'foldkit';
import type { Awareness } from 'y-protocols/awareness';
import { anonUser, PALETTE } from '../../editor/collab';
import { resolveAuthedIdentity, useOptionalSessionUser } from '../collabIdentity';
import { usePagePresence, usePublishPagePresence } from '../presence';
import { Message } from '../table/page/message';
import { Model } from '../table/page/model';
import { clearRoomParams, sessionFor, setRoomParams } from '../table/page/session';
import { init, update } from '../table/page/update';
import { view } from '../table/page/view';
import '../../tables/i18n/register';

/** What the shell header's export menu needs from the table: the active view and the saved views. */
export interface TableViewState {
  activeViewId: string;
  views: { id: string; name: string }[];
}

export interface NativeTableHostProps {
  pageId: string;
  canEdit: boolean;
  /** The space slug, for the `user` column's people. Absent for a share guest, whose session cannot ask. */
  space?: string | undefined;
  /** `{ share: <token> }` for a share-link guest. */
  collabParams?: Record<string, string> | undefined;
  onViewState?: ((state: TableViewState | null) => void) | undefined;
}

const PHONE_QUERY = '(max-width: 767px)';

/**
 * The native table page inside the React page host. It owns one Foldkit runtime for the life of the page:
 * props reach it as Messages, and the header's view state and the room's people reach the shell through the host's hooks.
 * It loads on demand, so the collaboration code stays out of the main chunk.
 */
export default function NativeTableHost({ pageId, canEdit, space, collabParams, onViewState }: NativeTableHostProps) {
  const { i18n } = useTranslation('tables');
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [searchParams] = useSearchParams();
  const row = searchParams.get('row');
  const authUser = useOptionalSessionUser();
  const identity = useMemo(() => (authUser ? resolveAuthedIdentity(authUser, PALETTE) : anonUser()), [authUser?.id, authUser?.name, authUser?.username]); // eslint-disable-line react-hooks/exhaustive-deps
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const containerRef = useRef<HTMLDivElement>(null);
  const send = useRef<((message: Message) => void) | null>(null);
  const [awareness, setAwareness] = useState<Awareness | null>(null);
  const onViewStateRef = useRef(onViewState);
  onViewStateRef.current = onViewState;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  // The key is part of element ids that become CSS selectors, so it keeps to letters, digits and dashes.
  const key = `table-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const shareToken = collabParams?.share ?? null;
  const ready = authUser !== undefined;

  useEffect(() => {
    const host = containerRef.current;

    if (!host || !ready) return;
    // The runtime takes over its container element, so it gets a child that React never renders into.
    const container = document.createElement('div');
    container.id = key;
    container.className = 'h-full min-h-0 w-full';
    host.appendChild(container);

    if (shareToken !== null) setRoomParams(key, { share: shareToken });
    const inbound = Port.inbound(Message);
    let last = '';
    let lastViews: unknown = null;
    let lastActive: string | undefined;
    let lastAwareness: Awareness | null = null;

    // The header and the presence count follow the page: they change when the active view, a view name or the room changes, not on a cell edit.
    const observe = (model: Model) => {
      const found = sessionFor(model.key)?.awareness ?? null;

      if (found !== lastAwareness) {
        lastAwareness = found;
        setAwareness(found);
      }

      const views = model.doc?.views ?? null;

      if (views === lastViews && model.saved?.id === lastActive && last !== '') return;
      lastViews = views;
      lastActive = model.saved?.id;

      const state =
        model.seeded && model.saved && views && views.length > 0
          ? { activeViewId: model.saved.id, views: views.map((item) => ({ id: item.id, name: item.name })) }
          : null;

      const next = JSON.stringify(state);

      if (next !== last) {
        last = next;
        onViewStateRef.current?.(state);
      }
    };

    const handle = Runtime.embed(
      Runtime.makeElement({
        Model,
        init: () => init(key, pageId, space ?? null, localeRef.current),
        update: (model, message) => {
          const result = update(model, message);
          observe(result.model);

          return result;
        },
        view: (model, h) =>
          view(
            model,
            {
              t: (name, values) => String(i18next.getFixedT(model.locale, 'tables')(name, values)),
              identity: identityRef.current,
            },
            h,
          ),
        subscriptions: Subscription.make<Model, Message>()(() => ({ input: Port.subscriptionEntry(inbound, (value) => value) })),
        ports: { inbound: { message: inbound } },
        container,
      }),
    );

    send.current = (message) => handle.ports.message.send(message);
    send.current(Message.LoadedPage({ isTable: true, canEdit, mentionable: [] }));

    return () => {
      send.current = null;
      handle.dispose();
      container.remove();
      clearRoomParams(key);
      setAwareness(null);
      onViewStateRef.current?.(null);
    };
  }, [key, pageId, canEdit, space, shareToken, ready]);

  useEffect(() => {
    const t = i18next.getFixedT(locale, 'tables');
    send.current?.(
      Message.ChangedLocale({
        locale,
        newView: String(t('view.newName')),
        newColumn: String(t('column.newName')),
        newSheet: String(t('sheets.newSheet')),
        columnWord: String(t('paste.columnWord')),
      }),
    );
  }, [locale, key, pageId, canEdit, space, shareToken, ready]);

  useEffect(() => {
    send.current?.(Message.LinkedRow({ rowId: row }));
  }, [row, key, pageId, canEdit, space, shareToken, ready]);

  // Below 768 px the page uses the phone layout, and follows the window at once. Without `matchMedia` it stays on the desktop layout.
  useEffect(() => {
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null;
    const report = () => send.current?.(Message.ChangedPhone({ phone: query?.matches ?? false }));
    report();
    query?.addEventListener('change', report);

    return () => query?.removeEventListener('change', report);
  }, [key, pageId, canEdit, space, shareToken, ready]);

  usePublishPagePresence(usePagePresence(awareness, identity));

  return <div ref={containerRef} data-onboarding-table className="ph-mask h-full min-h-0 w-full" />;
}
