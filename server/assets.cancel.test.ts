/**
 * A store write whose cancel signal already fired starts no backend IO and
 * fails at once: a finalizer that detected a lost permit cannot begin a new
 * store (MT42 amendment).
 */
import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const captured = vi.hoisted((): { requests: number } => ({ requests: 0 }));

vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('@aws-sdk/client-s3')>();

  return {
    ...sdk,
    S3Client: class extends sdk.S3Client {
      constructor(...args: ConstructorParameters<typeof sdk.S3Client>) {
        super(...args);
        this.middlewareStack.add(() => async () => {
          captured.requests++;
          throw new Error('request captured before network transport');
        }, { step: 'build', name: 'captureRequest' });
      }
    },
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  captured.requests = 0;
});

describe('cancelled store write', () => {
  it('starts no S3 request when the cancel signal already fired', async () => {
    vi.stubEnv('ASSET_BACKEND', 's3');
    vi.stubEnv('S3_REGION', 'eu-west-1');
    vi.stubEnv('S3_BUCKET', 'sotai-test');
    vi.stubEnv('AWS_ACCESS_KEY_ID', randomBytes(16).toString('hex'));
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', randomBytes(32).toString('hex'));
    const { storeBlob } = await import('./assets.js');
    const cancel = AbortSignal.abort(new Error('permit lost'));
    await expect(storeBlob('ab'.repeat(32), Buffer.from('late'), { contentType: 'text/plain', inline: false, sandbox: true }, cancel))
      .rejects.toThrow('permit lost');
    expect(captured.requests).toBe(0);
  });
});
