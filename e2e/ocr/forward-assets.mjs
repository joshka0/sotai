import cp from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const original = cp.spawn;

const keys = ['ASSET_BACKEND', 'S3_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'S3_BUCKET'];

const assets = Object.fromEntries(keys.map(key => [key, process.env[key]]));

cp.spawn = function (file, argv, options) {
  let args = Array.isArray(argv) ? [...argv] : argv;
  let settings = options;

  if (process.env.OCR_FORWARD_ASSETS === '1' && Array.isArray(args) && args.some(arg => typeof arg === 'string' && /(?:^|\/)server\/index\.ts$/.test(arg))) {
    settings = { ...options, env: { ...(options?.env ?? process.env), ...assets } };

    if (process.env.OCR_FORWARD_RECEIPT) fs.appendFileSync(process.env.OCR_FORWARD_RECEIPT, JSON.stringify({ parent: process.pid, kind: 'server-environment', backend: assets.ASSET_BACKEND, keys }) + '\n');
  }

  if (Array.isArray(args) && args.some(arg => typeof arg === 'string' && /(?:^|\/)vitest(?:\.mjs)?(?:\/vitest\.mjs)?$/.test(arg)) && !args.some(arg => typeof arg === 'string' && arg.startsWith('--maxWorkers'))) {
    args.push('--maxWorkers', '2');

    if (process.env.OCR_FORWARD_RECEIPT) fs.appendFileSync(process.env.OCR_FORWARD_RECEIPT, JSON.stringify({ parent: process.pid, kind: 'vitest-workers', maxWorkers: 2 }) + '\n');
  }

  return Reflect.apply(original, this, [file, args, settings]);
};

syncBuiltinESMExports();
