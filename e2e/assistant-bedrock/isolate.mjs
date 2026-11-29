import net from 'node:net';
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { registerHooks, syncBuiltinESMExports } from 'node:module';

const receipt = process.env.BEDROCK_GATE_EGRESS_RECEIPT;

function record(kind) { if (receipt) fs.appendFileSync(receipt, JSON.stringify({ kind }) + '\n'); }

const connect = net.Socket.prototype.connect;

net.Socket.prototype.connect = function (...args) {
  let options = args[0];

  if (Array.isArray(options)) options = options[0];
  const host = typeof options === 'object' ? options.host : typeof args[1] === 'string' ? args[1] : 'localhost';
  const unix = typeof options === 'object' && typeof options.path === 'string' || typeof options === 'string' && options.startsWith('/');
  const pipe = typeof options === 'object' ? options.path : options;
  const compilerPipe = unix && typeof pipe === 'string' && /\/tsx-[^/]+\/\d+\.pipe$/.test(pipe);

  if (unix && !compilerPipe || !unix && !['127.0.0.1', 'localhost', '::1', undefined].includes(host)) {
    record('blocked-external-connection');
    throw new Error('Acceptance gate blocked external connection');
  }

  return Reflect.apply(connect, this, args);
};

for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  const original = childProcess[name];
  childProcess[name] = function (...args) {
    if (name === 'spawn' && typeof args[0] === 'string' && /\/node_modules\/@esbuild\/[^/]+\/bin\/esbuild$/.test(args[0]) && Array.isArray(args[1]) && args[1].every(arg => arg === '--ping' || /^--service=[0-9.]+$/.test(arg))) return Reflect.apply(original, this, args);
    record('blocked-child-process'); throw new Error('Acceptance gate blocked child process');
  };
}

syncBuiltinESMExports();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@cursor/sdk' || specifier.includes('/@cursor/sdk/')) {
      if (process.env.BEDROCK_GATE_CURSOR_RECEIPT) return { url: new URL('./cursor-fixture.mjs', import.meta.url).href, shortCircuit: true };
      record('cursor-module-load'); throw new Error('Acceptance gate blocked Cursor SDK');
    }

    return nextResolve(specifier, context);
  },
});
