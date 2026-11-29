import { createHash, randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const captured = vi.hoisted((): { requests: unknown[]; accessKeys: string[] } => ({ requests: [], accessKeys: [] }));

vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('@aws-sdk/client-s3')>();

  return {
    ...sdk,
    S3Client: class extends sdk.S3Client {
      constructor(...args: ConstructorParameters<typeof sdk.S3Client>) {
        super(...args);
        this.middlewareStack.add(() => async (input) => {
          captured.requests.push(input.request);
          captured.accessKeys.push((await this.config.credentials()).accessKeyId);
          throw new Error('request captured before network transport');
        }, { step: 'build', name: 'captureRequest' });
      }
    },
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  captured.requests.length = 0;
  captured.accessKeys.length = 0;
});

describe('S3 asset request addressing', () => {
  it.each([
    { endpoint: undefined, hostname: 'sotai-test.s3.eu-west-1.amazonaws.com', prefix: '' },
    { endpoint: 'http://minio.example.com:9000', hostname: 'minio.example.com', prefix: '/sotai-test' },
  ])('addresses objects with endpoint $endpoint', async ({ endpoint, hostname, prefix }) => {
    vi.stubEnv('ASSET_BACKEND', 's3');
    vi.stubEnv('S3_ENDPOINT', endpoint);
    vi.stubEnv('S3_REGION', 'eu-west-1');
    vi.stubEnv('S3_BUCKET', 'sotai-test');
    vi.stubEnv('S3_ACCESS_KEY', undefined);
    vi.stubEnv('S3_SECRET_KEY', undefined);
    const accessKey = randomBytes(16).toString('hex');
    vi.stubEnv('AWS_ACCESS_KEY_ID', accessKey);
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', randomBytes(32).toString('hex'));
    const { putAsset } = await import('./assets.js');
    const bytes = Buffer.from('endpoint regression');
    await expect(putAsset(bytes, { mime: 'text/plain', filename: 'test.txt' }, null))
      .rejects.toThrow('request captured before network transport');
    expect(captured.requests).toEqual([expect.objectContaining({
      hostname,
      path: `${prefix}/${createHash('sha256').update(bytes).digest('hex')}`,
    })]);
    expect(captured.accessKeys).toEqual([accessKey]);
  });
});
