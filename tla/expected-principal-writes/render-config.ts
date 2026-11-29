import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const values = z
  .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
  .parse(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '.run/wire-values.json'), 'utf8')));

let config = fs.readFileSync(process.argv[2], 'utf8');

const model = /Module: (\w+)/.exec(config)?.[1] ?? 'ExpectedPrincipalWrites';

const required =
  model === 'FoldkitGenerations'
    ? ['CheckGeneration', 'RefuseCapturedGeneration', 'WaitForRelease', 'AdvanceGeneration', 'CheckAdmission', 'CaptureReconnect', 'KeepSocketActor']
    : model === 'OwnedRecovery'
      ? ['MetadataVersion', 'PagesStore', 'DirtyStore', 'YNamespacePrefix', 'OwnerPageTupleKey']
      : model === 'SocketOrigin'
        ? ['OriginChecksFirst']
        : model === 'CredentialAdmission'
          ? [
              'WriteScope',
              'UseWriteClient',
              'SessionKind',
              'PatKind',
              'OAuthKind',
              'ConfirmCommit',
              'ExpireTransactionScope',
              'RegistrationChecksBeforeAllocation',
            ]
          : model === 'SocketPreparation'
            ? ['PendingWatchBeforeCheck', 'ActivationOutsideCredential']
            : ['RefusalCloseCode', 'RefusalTag', 'HeaderName', 'QueryName', 'ServerOnlyPeerDelivery'];

for (const name of required) {
  const value = values[name];

  if (value === undefined) throw new Error(`No bound source value: ${name}`);

  // A mutant intentionally changes its protocol flag; retain that changed value.
  if (typeof value === 'boolean' && config.includes(`${name} = FALSE`)) continue;
  const serialized = typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : JSON.stringify(value);
  const pattern = new RegExp(` ${name} = [^\\n]+`);

  if (!pattern.test(config)) throw new Error(`The model config lacks bound value ${name}`);
  config = config.replace(pattern, ` ${name} = ${serialized}`);
}

fs.writeFileSync(process.argv[3], config);
