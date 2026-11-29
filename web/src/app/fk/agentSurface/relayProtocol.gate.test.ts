// Gate tests for the dev relay's wire protocol, written from failure list m5 (R1–R3) and the doc comments of
// `relayProtocol.ts`, not from its implementation.
import { describe, expect, it } from 'vitest';
import { MAX_RELAY_MESSAGE, parsePageMessage, parseRequest, relayTarget } from './relayProtocol';

describe('R1 relayTarget accepts only a local ws address with a token and a user port', () => {
  it('R1 accepts ws://127.0.0.1 and ws://localhost with a token', () => {
    expect(relayTarget('ws://127.0.0.1:8787#abc')).toEqual({ url: expect.stringMatching(/^ws:\/\/127\.0\.0\.1:8787\/?$/), token: 'abc' });
    expect(relayTarget('ws://localhost:1024#t')?.token).toBe('t');
    expect(relayTarget('ws://localhost:65535#t')?.token).toBe('t');
  });
  it.each([
    ['a non-local host', 'ws://example.com:8787#abc'],
    ['a LAN address', 'ws://192.168.1.5:8787#abc'],
    ['a host that starts like localhost', 'ws://localhost.example.com:8787#abc'],
    ['wss to a remote', 'wss://example.com:8787#abc'],
    ['wss to localhost', 'wss://localhost:8787#abc'],
    ['http', 'http://127.0.0.1:8787#abc'],
    ['a missing token', 'ws://127.0.0.1:8787'],
    ['an empty token', 'ws://127.0.0.1:8787#'],
    ['port 1023', 'ws://127.0.0.1:1023#abc'],
    ['port 0', 'ws://127.0.0.1:0#abc'],
    ['port 65536', 'ws://127.0.0.1:65536#abc'],
    ['no port', 'ws://127.0.0.1#abc'],
    ['credentials before the host', 'ws://user@127.0.0.1:8787#abc'],
  ])('R1 refuses %s', (_label, setting) => {
    expect(relayTarget(setting)).toBeNull();
  });
});

describe('R2 parseRequest accepts only known methods, integer ids and messages within the limit', () => {
  it('R2 accepts each relay method', () => {
    for (const method of ['tools', 'view', 'call', 'host', 'checkTour', 'proposeTour'])
      expect(parseRequest(JSON.stringify({ id: 1, method })), method).toMatchObject({ id: 1, method });
    expect(parseRequest(JSON.stringify({ id: 2, method: 'call', params: { name: 'sidebar.RowToggled', args: { id: 'x' } } })))
      .toEqual({ id: 2, method: 'call', params: { name: 'sidebar.RowToggled', args: { id: 'x' } } });
  });
  it.each([
    ['an unknown method', { id: 1, method: 'eval' }],
    ['an inherited method name', { id: 1, method: 'toString' }],
    ['no method', { id: 1 }],
    ['a fractional id', { id: 1.5, method: 'tools' }],
    ['a string id', { id: '1', method: 'tools' }],
    ['no id', { method: 'tools' }],
    ['a NaN-like id', { id: null, method: 'tools' }],
  ])('R2 refuses %s', (_label, value) => {
    expect(parseRequest(JSON.stringify(value))).toBeNull();
  });
  it('R2 refuses an id above the safe integer range, non-JSON and a non-object', () => {
    expect(parseRequest('{"id":1e300,"method":"tools"}')).toBeNull();
    expect(parseRequest('not json')).toBeNull();
    expect(parseRequest('[1]')).toBeNull();
    expect(parseRequest('null')).toBeNull();
  });
  it('R2 refuses a message over MAX_RELAY_MESSAGE and accepts one at the limit', () => {
    const at = (size: number) => {
      const base = JSON.stringify({ id: 1, method: 'call', params: { name: 'x', args: { pad: '' } } });

      return JSON.stringify({ id: 1, method: 'call', params: { name: 'x', args: { pad: 'a'.repeat(size - base.length) } } });
    };

    expect(at(MAX_RELAY_MESSAGE)).toHaveLength(MAX_RELAY_MESSAGE);
    expect(parseRequest(at(MAX_RELAY_MESSAGE))).not.toBeNull();
    expect(parseRequest(at(MAX_RELAY_MESSAGE + 1))).toBeNull();
  });
});

describe('R3 parsePageMessage accepts a response with exactly one of result and error, and only the sotai hello', () => {
  it('R3 accepts a result, a null result, an error and the hello', () => {
    expect(parsePageMessage(JSON.stringify({ id: 3, result: { ok: true } }))).toEqual({ id: 3, result: { ok: true } });
    expect(parsePageMessage(JSON.stringify({ id: 3, result: null }))).toEqual({ id: 3, result: null });
    expect(parsePageMessage(JSON.stringify({ id: 3, error: 'no' }))).toEqual({ id: 3, error: 'no' });
    expect(parsePageMessage(JSON.stringify({ hello: 'sotai-agent-page', token: 'abc' }))).toEqual({ hello: 'sotai-agent-page', token: 'abc' });
  });
  it.each([
    ['both result and error', { id: 3, result: 1, error: 'no' }],
    ['neither result nor error', { id: 3 }],
    ['a non-string error', { id: 3, error: { message: 'no' } }],
    ['a hello with another name', { hello: 'other-page', token: 'abc' }],
    ['a hello without a token', { hello: 'sotai-agent-page' }],
    ['a hello with a non-string token', { hello: 'sotai-agent-page', token: 1 }],
    ['a fractional id', { id: 3.5, result: 1 }],
  ])('R3 refuses %s', (_label, value) => {
    expect(parsePageMessage(JSON.stringify(value))).toBeNull();
  });
  it('R3 refuses a message over MAX_RELAY_MESSAGE', () => {
    expect(parsePageMessage(JSON.stringify({ id: 1, result: 'a'.repeat(MAX_RELAY_MESSAGE) }))).toBeNull();
  });
});
