// Gate tests for the toolsChanged wire protocol (T1–T3 of failure-list-jos14-relay-tools-changed.md).
import { describe, expect, it } from 'vitest';
import { parsePageMessage, parseRequest } from '../web/src/app/fk/agentSurface/relayProtocol';

describe('T1–T3 relayProtocol toolsChanged', () => {
  it('T1 parsePageMessage accepts {"toolsChanged": true}', () => {
    expect(parsePageMessage(JSON.stringify({ toolsChanged: true }))).toEqual({ toolsChanged: true });
  });

  it.each([
    ['false', { toolsChanged: false }],
    ['1', { toolsChanged: 1 }],
    ['"yes"', { toolsChanged: 'yes' }],
    ['null', { toolsChanged: null }],
    ['an id field', { toolsChanged: true, id: 1 }],
    ['a result field', { toolsChanged: true, result: null }],
    ['an error field', { toolsChanged: true, error: 'no' }],
    ['a hello field', { toolsChanged: true, hello: 'sotai-agent-page' }],
    ['a token field', { toolsChanged: true, token: 'abc' }],
    ['hello and token fields', { toolsChanged: true, hello: 'sotai-agent-page', token: 'abc' }],
    ['an extra field', { toolsChanged: true, extra: 1 }],
    ['toolsChanged false with id and result', { toolsChanged: false, id: 1, result: 1 }],
  ])('T2 parsePageMessage rejects toolsChanged with %s', (_label, value) => {
    expect(parsePageMessage(JSON.stringify(value))).toBeNull();
  });

  it.each([
    ['bare toolsChanged marker', { toolsChanged: true }],
    ['toolsChanged method', { id: 1, method: 'toolsChanged' }],
    ['id with toolsChanged field', { id: 1, toolsChanged: true }],
  ])('T3 parseRequest rejects %s', (_label, value) => {
    expect(parseRequest(JSON.stringify(value))).toBeNull();
  });
});
