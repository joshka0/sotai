import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const root = path.resolve(import.meta.dirname, '../..');

const receipt = process.env.CONTENT_COMPOSE_RECEIPT;

const execute = cp.execFileSync;

cp.execFileSync = function (executable, args, ...options) {
  if (receipt && path.resolve(receipt).startsWith(path.join(root, 'e2e/content-store/artifacts') + path.sep)
      && path.basename(executable) === 'docker' && Array.isArray(args) && args[0] === 'compose') {
    const project = args[args.indexOf('-p') + 1];
    const config = args[args.indexOf('-f') + 1];

    if (args.includes('-p') && args.includes('-f') && /^sotai-[a-z0-9-]+$/.test(project)
        && fs.realpathSync(config).startsWith(root + path.sep)) {
      fs.appendFileSync(receipt, JSON.stringify({ project, file: path.relative(root, fs.realpathSync(config)) }) + '\n');
    }
  }

  return execute.call(this, executable, args, ...options);
};

syncBuiltinESMExports();
