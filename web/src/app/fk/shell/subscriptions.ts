import { Option, Schema, Stream } from 'effect';
import { Dom } from 'foldkit';
import { SEARCH_REQUEST_EVENT } from '../../../markdown/searchEvent';
import { BridgeEvent } from '../root/bridge';
import { isCurrentSession } from '../session/unauthorized';
import { Message } from './model';

declare global {
  interface WindowEventMap { 'sotai:search-request': CustomEvent<unknown> }
}

const SearchDetail = Schema.Struct({ query: Schema.String });

export function shellEvents(instance: string, generation: number, routeLifetime: number, pathname: string): Stream.Stream<BridgeEvent> {
  const current = () => isCurrentSession({ instance, generation }) && window.location.pathname === pathname;
  const send = (message: Message) => BridgeEvent.Shell({ generation, routeLifetime, message });

  const keys = Dom.streamFromEventFilterMap({
    target: () => document, type: 'keydown', filterMapEvent: event => {
      if (!current()) return Option.none();

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();

        return Option.some(send(Message.OpenSearch({ query: '' })));
      }

      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'b' || event.defaultPrevented) return Option.none();
      const target = event.target;

      if (target instanceof Element && (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') ||
          (target instanceof HTMLElement && target.isContentEditable))) return Option.none();
      event.preventDefault();

      return Option.some(send(Message.ToggleSidebar()));
    },
  });

  const alternate = Dom.streamFromEventFilterMap({
    target: () => document, type: 'keydown', options: { capture: true }, filterMapEvent: event => {
      if (!current() || !event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.code !== 'KeyT') return Option.none();
      event.preventDefault();
      event.stopPropagation();

      return Option.some(send(Message.ToggleSidebar()));
    },
  });

  const search = Dom.streamFromEventFilterMap({
    target: () => window, type: SEARCH_REQUEST_EVENT, filterMapEvent: event => {
      if (!current()) return Option.none();
      const detail = Schema.decodeUnknownOption(SearchDetail)(event.detail);

      return Option.some(send(Message.OpenSearch({ query: Option.getOrElse(detail, () => ({ query: '' })).query })));
    },
  });

  return Stream.mergeAll([keys, alternate, search], { concurrency: 3 });
}
