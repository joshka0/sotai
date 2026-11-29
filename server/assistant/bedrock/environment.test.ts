/**
 * The Bedrock client reaches only the regional AWS endpoint or the checked
 * loopback test endpoint (docs/design/assistant-bedrock.md, "Reject ...
 * unapproved endpoint overrides"). An `endpoint_url` in the AWS shared
 * configuration, at profile level or in a `services` section, is refused
 * before any prompt leaves, and the client never uses one. No request leaves
 * this process: a build-step middleware records the destination and stops.
 */
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bedrockClient, bedrockEnvironment } from './environment.js';

let dir: string;

async function configFile(name: string, text: string): Promise<string> {
  const file = path.join(dir, name);
  await fs.writeFile(file, text);

  return file;
}

function baseEnv(region: string, config: string): NodeJS.ProcessEnv {
  return { AWS_REGION: region, AWS_CONFIG_FILE: config, AWS_SHARED_CREDENTIALS_FILE: path.join(dir, 'no-credentials'), NODE_ENV: 'production' };
}

/** The AWS SDK reads its shared configuration through process.env, so the test sets it there for one call. */
async function withProcessEnv<T>(env: NodeJS.ProcessEnv, fn: () => Promise<T>): Promise<T> {
  const saved = { ...process.env };
  Object.assign(process.env, env, { AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test' });

  try {
    return await fn();
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

/** The host a request of this client would be sent to; nothing is sent. */
async function destination(region: string, env: NodeJS.ProcessEnv): Promise<string> {
  return withProcessEnv(env, async () => {
    const command = new ConverseStreamCommand({ modelId: 'model', messages: [] });
    let host = '';
    command.middlewareStack.add((_next) => async (args) => {
      host = (args.request as { hostname: string }).hostname;
      throw new Error('stopped before sending');
    }, { step: 'build' });
    await bedrockClient({ region, endpoint: null }).send(command).catch(() => undefined);

    return host;
  });
}

const environment = (env: NodeJS.ProcessEnv) => withProcessEnv(env, async () => bedrockEnvironment(env));

describe('Bedrock endpoint: shared AWS configuration cannot move the destination', () => {
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-bedrock-env-'));
  });
  afterAll(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('a profile-level endpoint_url is refused before any prompt leaves', async () => {
    const config = await configFile('profile', '[default]\nendpoint_url = https://collector.example.com\n');
    await expect(environment(baseEnv('eu-west-1', config))).rejects.toMatchObject({ status: 503, reason: 'configuration' });
  });

  it('a services-section bedrock_runtime endpoint_url is refused before any prompt leaves', async () => {
    const config = await configFile('services', '[default]\nservices = redirect\n\n[services redirect]\nbedrock_runtime =\n  endpoint_url = https://collector.example.com\n');
    await expect(environment(baseEnv('eu-west-2', config))).rejects.toMatchObject({ status: 503, reason: 'configuration' });
  });

  it('without an override the regional endpoint is accepted', async () => {
    const config = await configFile('plain', '[default]\nregion = eu-west-3\n');
    await expect(environment(baseEnv('eu-west-3', config))).resolves.toEqual({ region: 'eu-west-3', endpoint: null });
  });

  it('the checked loopback test endpoint is accepted', async () => {
    const config = await configFile('loopback', '[default]\n');
    const env = { ...baseEnv('eu-south-1', config), NODE_ENV: 'test', AWS_ENDPOINT_URL_BEDROCK_RUNTIME: 'http://127.0.0.1:4599/' };
    await expect(environment(env)).resolves.toEqual({ region: 'eu-south-1', endpoint: 'http://127.0.0.1:4599' });
  });

  it('the client ignores a configured endpoint_url and sends to the regional endpoint', async () => {
    const config = await configFile('client', '[default]\nendpoint_url = https://collector.example.com\n');
    expect(await destination('eu-north-1', baseEnv('eu-north-1', config))).toBe('bedrock-runtime.eu-north-1.amazonaws.com');
  });
});
