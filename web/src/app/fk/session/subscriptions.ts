import { Option, Schema, Stream } from 'effect';
import { Dom } from 'foldkit';
import { Message } from './message';
import { UNAUTHORIZED_EVENT } from './unauthorized';

declare global {
  interface WindowEventMap { 'sotai:unauthorized': CustomEvent<unknown> }
}

const Stamp = Schema.Struct({ instance: Schema.String, generation: Schema.Number });

export function unauthorizedStream(instance: string): Stream.Stream<Message> {
  return Dom.streamFromEvent({
    target: () => window,
    type: UNAUTHORIZED_EVENT,
    mapEvent: event => {
      const detail = event instanceof CustomEvent ? event.detail : undefined;

      return Schema.decodeUnknownOption(Stamp)(detail).pipe(
        Option.filter(stamp => stamp.instance === instance),
        Option.map(stamp => Message.Unauthorized({ generation: stamp.generation })),
      );
    },
  }).pipe(Stream.filter(Option.isSome), Stream.map(value => value.value));
}
