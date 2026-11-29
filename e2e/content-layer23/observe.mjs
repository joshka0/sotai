import fs from 'node:fs';
import fsp from 'node:fs/promises';
import cp from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';

const output = process.env.LAYER23_OBSERVER;

const root = path.resolve(process.env.LAYER23_DATA);

const append = fs.appendFileSync.bind(fs);

const emit = (entry) => append(output, JSON.stringify({ pid: process.pid, at: Date.now(), ...entry }) + '\n');

const fileName = (value) =>
  value instanceof URL ? fileURLToPath(value) : Buffer.isBuffer(value) ? value.toString() : typeof value === 'string' ? value : undefined;

function preserve(wrapped, original) {
  for (const key of Reflect.ownKeys(original)) {
    if (['name', 'length', 'prototype', 'arguments', 'caller'].includes(key) || key === Symbol.for('nodejs.util.promisify.custom')) continue;
    Object.defineProperty(wrapped, key, Object.getOwnPropertyDescriptor(original, key));
  }

  return wrapped;
}

function observe(op, args) {
  for (const arg of args.slice(0, /rename|copyFile|link/.test(op) ? 2 : 1)) {
    const name = fileName(arg);

    if (name) {
      const absolute = path.resolve(name);

      if (absolute === path.join(root, 'repos') || absolute.startsWith(path.join(root, 'repos') + path.sep))
        emit({ kind: 'disk', op, path: absolute.slice(root.length + 1) });
    }
  }
}

for (const api of [fs, fsp]) {
  for (const name of Object.keys(api)) {
    if (
      !/^(?:access|appendFile|chmod|chown|copyFile|cp|createReadStream|createWriteStream|exists|lstat|link|mkdir|mkdtemp|open|opendir|readFile|readdir|readlink|realpath|rename|rm|rmdir|stat|symlink|truncate|unlink|utimes|watch|writeFile)(?:Sync)?$/.test(
        name,
      ) ||
      typeof api[name] !== 'function'
    )
      continue;
    const original = api[name];
    api[name] = preserve(function (...args) {
      observe(name, args);

      return Reflect.apply(original, this, args);
    }, original);
  }
}

for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync', 'fork']) {
  const original = cp[name];

  const record = (args) => {
    const executable = typeof args[0] === 'string' ? args[0] : '';

    if (/(?:^|[/\s;&|])git(?:\s|$)/.test(executable)) emit({ kind: 'git', op: name, command: executable, args: Array.isArray(args[1]) ? args[1] : [] });
  };

  cp[name] = preserve(function (...args) {
    record(args);

    return Reflect.apply(original, this, args);
  }, original);
  const custom = Symbol.for('nodejs.util.promisify.custom');

  if (original[custom])
    Object.defineProperty(cp[name], custom, {
      value: function (...args) {
        record(args);

        return Reflect.apply(original[custom], this, args);
      },
    });
}

syncBuiltinESMExports();

emit({ kind: 'ready' });
