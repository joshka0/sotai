import assert from 'node:assert/strict';

export type Event = { type: string; body: Record<string, unknown>; exception?: boolean };

export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc ^= byte;

    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function header(name: string, value: string) {
  const key = Buffer.from(name); const text = Buffer.from(value);
  const size = Buffer.alloc(2); size.writeUInt16BE(text.length);

  return Buffer.concat([Buffer.from([key.length]), key, Buffer.from([7]), size, text]);
}

export function encode(event: Event) {
  const headers = Buffer.concat([
    header(':message-type', event.exception ? 'exception' : 'event'),
    header(event.exception ? ':exception-type' : ':event-type', event.type),
    header(':content-type', 'application/json'),
  ]);

  const payload = Buffer.from(JSON.stringify(event.body));
  const prelude = Buffer.alloc(12);
  prelude.writeUInt32BE(16 + headers.length + payload.length);
  prelude.writeUInt32BE(headers.length, 4);
  prelude.writeUInt32BE(crc32(prelude.subarray(0, 8)), 8);
  const message = Buffer.concat([prelude, headers, payload]);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(message));

  return Buffer.concat([message, checksum]);
}

export const event = (type: string, body: Record<string, unknown>): Event => ({ type, body });

export const begin = () => event('messageStart', { role: 'assistant' });

export const delta = (text: string, index = 0) => event('contentBlockDelta', { contentBlockIndex: index, delta: { text } });

export const blockEnd = (index = 0) => event('contentBlockStop', { contentBlockIndex: index });

export const stop = (stopReason = 'end_turn') => event('messageStop', { stopReason });

export const usage = (outputTokens = 8) => event('metadata', { usage: { inputTokens: 20, outputTokens, totalTokens: 20 + outputTokens }, metrics: { latencyMs: 1 } });

export const answer = (text = 'Gate answer café 🦊.') => [begin(), delta(text), blockEnd(), stop(), usage()];

export function tool(id: string, input: unknown, name = 'sotai_read_page', toolUseId = 'gate-tool-1', index = 0): Event[] {
  const json = typeof input === 'string' ? input : JSON.stringify(input ?? { id });
  const middle = Math.max(1, Math.floor(json.length / 2));

  return [
    event('contentBlockStart', { contentBlockIndex: index, start: { toolUse: { toolUseId, name } } }),
    event('contentBlockDelta', { contentBlockIndex: index, delta: { toolUse: { input: json.slice(0, middle) } } }),
    event('contentBlockDelta', { contentBlockIndex: index, delta: { toolUse: { input: json.slice(middle) } } }),
    blockEnd(index),
  ];
}

export const toolTurn = (id: string, input: unknown = { id }, name = 'sotai_read_page', toolUseId?: string) => [begin(), ...tool(id, input, name, toolUseId), stop('tool_use'), usage()];

export async function checkEncoding() {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  // The independent SDK decoder rejects corrupt frames and verifies both CRCs.
  const { EventStreamCodec } = await import('@smithy/core/event-streams');
  const codec = new EventStreamCodec(bytes => Buffer.from(bytes).toString('utf8'), text => Buffer.from(text));

  for (const item of [...answer(), ...toolTurn('invented-page')]) {
    const bytes = encode(item); const decoded = codec.decode(bytes);
    assert.equal(decoded.headers[':event-type']?.value, item.type);
    assert.deepEqual(JSON.parse(Buffer.from(decoded.body).toString()), item.body);
    const broken = Buffer.from(bytes); broken[broken.length - 1] ^= 1;
    assert.throws(() => codec.decode(broken));
  }
}
