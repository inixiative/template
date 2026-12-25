import { describe, expect, it } from 'bun:test';
import { createS3Client, type S3StorageConfig } from '#/lib/storage/client/s3';

const config: S3StorageConfig = {
  endpoint: 'http://localhost:9000',
  region: 'us-east-1',
  accessKeyId: 'SHAREDKEYID',
  secretAccessKey: 'shared-secret',
  forcePathStyle: true,
  buckets: { system: 'system-bucket', user: 'user-bucket' },
};

const signingKeyIdOf = async (
  storage: ReturnType<typeof createS3Client>,
  bucket: 'system' | 'user',
) => {
  const { url } = await storage.presignGet({ bucket, key: 'object.txt' });
  return new URL(url).searchParams.get('X-Amz-Credential')?.split('/')[0];
};

describe('s3 storage credentials per bucket', () => {
  it('signs both buckets with the shared key pair when no user pair is set', async () => {
    const storage = createS3Client(config);
    expect(await signingKeyIdOf(storage, 'system')).toBe('SHAREDKEYID');
    expect(await signingKeyIdOf(storage, 'user')).toBe('SHAREDKEYID');
  });

  it('signs the user bucket with its own key pair when one is set', async () => {
    const storage = createS3Client({
      ...config,
      userCredentials: { accessKeyId: 'USERKEYID', secretAccessKey: 'user-secret' },
    });
    expect(await signingKeyIdOf(storage, 'system')).toBe('SHAREDKEYID');
    expect(await signingKeyIdOf(storage, 'user')).toBe('USERKEYID');
  });
});
