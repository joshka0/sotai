import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import assert from 'node:assert/strict';
import { BinaryReader, WireType } from '@bufbuild/protobuf';

// Cursor SDK 1.0.35 BidiAppendRequest: field 1 is hex text; field 4 is bytes.
function appendData(body: Buffer): Buffer {
  const reader = new BinaryReader(body);
  let data = Buffer.alloc(0);

  while (reader.pos < reader.len) {
    const [field, wire] = reader.tag();

    if (field === 1 && wire === WireType.LengthDelimited) data = Buffer.from(reader.string(), 'hex');
    else if (field === 4 && wire === WireType.LengthDelimited) data = Buffer.from(reader.bytes());
    else reader.skip(wire, field);
  }

  return data;
}

export class ModelStub {
  paths: string[] = [];
  pending = new Set<ServerResponse>();
  private streams = new Map<string, ServerResponse>();
  private inputs = new Map<string, Buffer[]>();
  private errors: string[] = [];
  server = http.createServer((request, response) => {
    void this.handle(request, response).catch((error) => {
      this.errors.push(String(error));
      response.writeHead(500);
      response.end();
    });
  });
  private async handle(request: IncomingMessage, response: ServerResponse) {
    const route = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    this.paths.push(route);

    if (route === '/aiserver.v1.BidiService/BidiAppend') {
      const id = request.headers['x-request-id'];
      assert.ok(typeof id === 'string');
      const chunks: Buffer[] = [];

      for await (const chunk of request) {
        assert.ok(Buffer.isBuffer(chunk));
        chunks.push(chunk);
      }

      const inputs = this.inputs.get(id) ?? [];
      inputs.push(appendData(Buffer.concat(chunks)));
      this.inputs.set(id, inputs);
      response.writeHead(200, { 'Content-Type': 'application/proto' });
      response.end();

      return;
    }

    request.resume();

    if (route === '/auth/exchange_user_api_key') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ accessToken: 'gate-local-access-token' }));
    } else if (route.endsWith('/GetUserPrivacyMode')) {
      response.writeHead(200, { 'Content-Type': 'application/proto' });
      response.end(Buffer.from([8, 1]));
    } else if (route === '/v1/me') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ apiKeyName: 'Local gate provider', userEmail: 'provider@example.com' }));
    } else if (route === '/v1/models') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ items: [{ id: 'auto', name: 'Auto' }] }));
    } else if (/^\/agent\.v1\.AgentService\/Run(?:SSE|Poll)?$/.test(route)) {
      const id = request.headers['x-request-id'];
      assert.ok(typeof id === 'string');
      response.writeHead(200, { 'Content-Type': 'application/connect+proto' });
      response.flushHeaders();
      this.pending.add(response);
      this.streams.set(id, response);
      response.on('close', () => {
        this.pending.delete(response);
        this.streams.delete(id);
        this.inputs.delete(id);
      });
    } else {
      response.writeHead(200, { 'Content-Type': 'application/proto' });
      response.end();
    }
  }
  async open() {
    await new Promise<void>((resolve) => this.server.listen(8298, '127.0.0.1', resolve));
  }
  streamFor(message: string) {
    if (this.errors.length) throw new Error(`local provider transport: ${this.errors.join('; ')}`);

    for (const [id, inputs] of this.inputs) {
      const response = this.streams.get(id);

      if (response && Buffer.concat(inputs).includes(Buffer.from(message))) return { id, response };
    }
  }
  text(response: ServerResponse, text: string) {
    const field = (bytes: Buffer) => Buffer.concat([Buffer.from([10, bytes.length]), bytes]);
    const message = field(field(field(Buffer.from(text))));
    const header = Buffer.alloc(5);
    header.writeUInt32BE(message.length, 1);
    response.write(Buffer.concat([header, message]));
  }
  async close() {
    for (const response of this.pending) response.destroy();
    this.server.closeAllConnections();
    await new Promise<void>((resolve, reject) => this.server.close((error) => (error ? reject(error) : resolve())));
  }
}
