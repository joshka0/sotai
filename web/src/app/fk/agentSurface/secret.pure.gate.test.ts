// Gate tests for write-only secrets (`admitSecret`, `admit`, `toolList`), written from the failure list
// (W1–W4), not from the implementation. A toy screen: a form with a token field.
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { describe, expect, it } from 'vitest';
import { checkPlan, type TourPolicy } from './tour.pure';
import { SecretAdmission, admit, admitSecret, MAX_SECRET, toolList, type Policy } from './surface.pure';

const Message = defineMessageUnion({ Opened: {}, TokenTyped: { filled: Schema.Boolean } });

type Msg = typeof Message.Type;

/** Tool arguments as they arrive on the wire: JSON text, decoded as JSON. */
const wire = Schema.decodeSync(Schema.fromJsonString(Schema.Json));

type Model = { open: boolean; locked: boolean };

const open: Model = { open: true, locked: false };

const VALUE = 'TOKEN-EXAMPLE-SECRET-1';

const policy: Policy<Model, Msg> = {
  screen: 'form',
  exposures: { Opened: { variant: Message.Opened, description: 'Open the form.' } },
  secrets: {
    FillToken: {
      description: 'Write the token into the token field.',
      allowed: model => !model.locked,
      offered: model => model.open ? null : 'the form is closed',
      target: 'token-input', filled: Message.TokenTyped({ filled: true }),
    },
  },
  view: model => ({ open: model.open }),
};

/** Args whose every read is recorded, so a test sees whether `admitSecret` looked at them. */
const watched = (target: Readonly<Record<PropertyKey, string>>) => {
  const reads: PropertyKey[] = [];

  const proxy = new Proxy(target, {
    get: (object, key) => { reads.push(key);

 return object[key]; },
    has: (object, key) => { reads.push(key);

 return Reflect.has(object, key); },
    ownKeys: object => { reads.push('ownKeys');

 return Reflect.ownKeys(object); },
    getOwnPropertyDescriptor: (object, key) => { reads.push(key);

 return Reflect.getOwnPropertyDescriptor(object, key); },
  });

  return { proxy, reads };
};

describe('write-only secrets gate', () => {
  it('W1: admitSecret never returns the value, and no refusal reason contains it', () => {
    const accepted = admitSecret(policy, open, { name: 'form.FillToken', args: { value: VALUE } }, true);
    expect(accepted).toEqual(SecretAdmission.Accepted({ target: 'token-input', filled: Message.TokenTyped({ filled: true }) }));
    expect(JSON.stringify(accepted)).not.toContain(VALUE);

    const refusals = [
      admitSecret(policy, { open: false, locked: false }, { name: 'form.FillToken', args: { value: VALUE } }, true),
      admitSecret(policy, { open: true, locked: true }, { name: 'form.FillToken', args: { value: VALUE } }, true),
      admitSecret(policy, open, { name: 'form.FillToken', args: { value: VALUE, extra: VALUE } }, true),
      admitSecret(policy, open, { name: 'form.FillToken', args: { value: `${VALUE}${'x'.repeat(MAX_SECRET)}` } }, true),
    ];

    for (const refusal of refusals) {
      expect(refusal._tag).toBe('Refused');
      const text = JSON.stringify(refusal);
      expect(text).not.toContain(VALUE);
    }
  });

  it('W2: a secret tool name is hidden to admit, so neither a call nor a tour plan can carry it', () => {
    {
      const actual = admit(policy, open, { name: 'form.FillToken', args: { value: VALUE } });

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'hidden' } });
    }

    {
      const actual = admit(policy, open, { name: 'form.FillToken', args: {} });

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'hidden' } });
    }

    const tour: TourPolicy<Model, Msg> = { surface: policy, personSteps: {}, typing: {}, step: model => model };
    const plan = checkPlan(tour, open, { question: 'Fill it', steps: [{ tool: 'form.FillToken', args: { value: VALUE }, say: 'Fill the token.' }] });
    expect(plan).toMatchObject({ ok: false, at: 0, refusal: { code: 'hidden' } });
    expect(JSON.stringify(plan)).not.toContain(VALUE);
  });

  it('W3: args other than exactly { value: 1..4096 characters } are refused as invalid', () => {
    const fill = (args?: Schema.Json) => admitSecret(policy, open, { name: 'form.FillToken', args }, true);
    expect(fill({ value: 'a' })._tag).toBe('Accepted');
    expect(fill({ value: 'a'.repeat(MAX_SECRET) })._tag).toBe('Accepted');

    for (const args of [
      { value: 'a', extra: 1 }, wire('{ "value": "a", "_tag": "TokenTyped" }'), { value: 1 }, { value: null }, { value: ['a'] }, { value: '' },
      { value: 'a'.repeat(MAX_SECRET + 1) }, {}, null, undefined, 'a', ['a'], { token: 'a' },
    ]) {
      const result = fill(args);
      expect(result, JSON.stringify(args)).toHaveProperty('_tag', 'Refused');
      expect(result, JSON.stringify(args)).toMatchObject({ refusal: { code: 'invalid' } });
    }
    // The tool tells the host the same limits.

    expect(MAX_SECRET).toBe(4096);
    const tools = toolList(policy, open);
    expect(tools.map(tool => tool.name)).toEqual(['form.Opened', 'form.FillToken']);
    expect(tools[1]!.inputSchema).toEqual({
      type: 'object', properties: { value: { type: 'string', minLength: 1, maxLength: 4096 } }, required: ['value'], additionalProperties: false,
    });
    // The root's second admission never sees the value: without it, args are not checked.
    expect(admitSecret(policy, open, { name: 'form.FillToken', args: undefined }, false)._tag).toBe('Accepted');
    {
      const actual = admitSecret(policy, { open: false, locked: false }, { name: 'form.FillToken', args: undefined }, false);

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'unavailable' } });
    }
  });

  it('W4: an unknown secret name is refused as hidden before its args are read', () => {
    for (const name of ['form.Unknown', 'form.Opened', 'other.FillToken', 'FillToken', 'form.', '']) {
      const { proxy, reads } = watched({ value: VALUE });
      const result = admitSecret(policy, open, { name, args: proxy }, true);
      {
        const actual = result;

        expect(actual, name).toHaveProperty('_tag', 'Refused');
        expect(actual, name).toMatchObject({ refusal: { code: 'hidden' } });
      }

      expect(reads, name).toEqual([]);
    }

    // A forbidden secret is refused before its args are read too (order: name, allowed, args, offered).
    const { proxy, reads } = watched({ value: VALUE });
    {
      const actual = admitSecret(policy, { open: true, locked: true }, { name: 'form.FillToken', args: proxy }, true);

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'forbidden' } });
    }

    expect(reads).toEqual([]);
    // Bad args on a hidden name still say only hidden.
    {
      const actual = admitSecret(policy, open, { name: 'form.Unknown', args: 42 }, true);

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'hidden' } });
    }
  });
});
