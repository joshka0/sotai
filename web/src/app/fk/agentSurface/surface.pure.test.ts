import { Schema, Predicate } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { describe, expect, it } from 'vitest';
import { Admission, admit, toolList, type Policy } from './surface.pure';

const Message = defineMessageUnion({
  Counted: { by: Schema.Number },
  Reset: {},
  Loaded: { value: Schema.Number },
});

type Message = typeof Message.Type;

type Model = { count: number; admin: boolean };

const policy: Policy<Model, Message> = {
  screen: 'counter',
  exposures: {
    Counted: { variant: Message.Counted, description: 'Add to the count.', offered: (model, message) => Predicate.isTagged(message, 'Counted') && model.count + message.by > 10 ? 'the count stops at 10' : null },
    Reset: { variant: Message.Reset, description: 'Back to zero.', allowed: model => model.admin },
  },
  view: model => ({ count: model.count }),
};

/** Tool arguments as they arrive on the wire: JSON text, decoded as JSON. */
const wire = Schema.decodeSync(Schema.fromJsonString(Schema.Json));

const call = (model: Model, name: string, args?: Schema.Json) => admit(policy, model, { name, args });

describe('the agent surface of a screen', () => {
  it('lists the exposed messages with a JSON Schema of their fields, and not a message the person may never send', () => {
    expect(toolList(policy, { count: 0, admin: true })[1]!.inputSchema).toEqual({ type: 'object', properties: {}, additionalProperties: false });
    const tools = toolList(policy, { count: 0, admin: false });
    expect(tools.map(tool => tool.name)).toEqual(['counter.Counted']);
    expect(tools[0]!.inputSchema).toMatchObject({ type: 'object', properties: { by: {} }, required: ['by'], additionalProperties: false });
  });

  it('turns an admitted call into the real message', () => {
    expect(call({ count: 0, admin: false }, 'counter.Counted', { by: 2 })).toEqual(Admission.Accepted({ message: Message.Counted({ by: 2 }) }));
  });

  it('refuses each kind of call it must not pass, with its own code', () => {
    const model = { count: 9, admin: false };

    const code = (name: string, args?: Schema.Json) => { const result = call(model, name, args);

 return Predicate.isTagged(result, 'Refused') ? result.refusal.code : 'accepted'; };

    expect(code('counter.Loaded', { value: 5 })).toBe('hidden');
    expect(code('counter.toString')).toBe('hidden');
    expect(code('other.Counted', { by: 1 })).toBe('hidden');
    expect(code('counter.Reset')).toBe('forbidden');
    expect(code('counter.Counted', { by: 'two' })).toBe('invalid');
    expect(code('counter.Counted', { by: 1, extra: true })).toBe('invalid');
    expect(code('counter.Counted', wire('{ "_tag": "Loaded", "by": 1 }'))).toBe('invalid');
    expect(code('counter.Counted', { by: 2 })).toBe('unavailable');
  });
});
