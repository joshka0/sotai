// Copied from e2e/theme/compose-receipt.mjs with this gate's artifact folder.
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const root = path.resolve(import.meta.dirname, '../..');

const receipt = process.env.ONBOARDING_COMPOSE_RECEIPT;

const execute = cp.execFileSync;

cp.execFileSync = function (executable, args, ...options) {
  if (receipt && path.resolve(receipt).startsWith(path.join(root, 'e2e/onboarding/artifacts') + path.sep)
      && path.basename(executable) === 'docker' && Array.isArray(args) && args[0] === 'compose') {
    const project = args[args.indexOf('-p') + 1];
    const config = args[args.indexOf('-f') + 1];

    if (args.includes('-p') && args.includes('-f') && /^sotai-[a-z0-9-]+$/.test(project)
        && fs.realpathSync(config).startsWith(root + path.sep)) {
      fs.appendFileSync(receipt, JSON.stringify({ project, file: path.relative(root, fs.realpathSync(config)) }) + '\n');
    }
  }

  if (receipt && path.resolve(receipt).startsWith(path.join(root, 'e2e/onboarding/artifacts') + path.sep)
      && path.basename(executable) === 'docker' && Array.isArray(args) && args[0] === 'run' && args.includes('--name')) {
    const name = args[args.indexOf('--name') + 1];

    if (/^sotai-[a-z0-9-]+$/.test(name)) {
      const exists = execute('docker', ['ps', '-aq', '--filter', `name=^/${name}$`], { encoding: 'utf8', timeout: 10000 }).trim();

      if (!exists) fs.appendFileSync(receipt, JSON.stringify({ container: name }) + '\n');
    }
  }

  return execute.call(this, executable, args, ...options);
};

syncBuiltinESMExports();
