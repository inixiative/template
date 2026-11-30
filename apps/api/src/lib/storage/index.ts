import { resolveAdapterForEnvironmentOrThrow } from '@template/shared/adapter';
import { createS3Client } from '#/lib/storage/client/s3';
import type { StorageClient } from '#/lib/storage/types';

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
};

const userBucketCredentials = () => {
  if (!process.env.STORAGE_USER_ACCESS_KEY_ID && !process.env.STORAGE_USER_SECRET_ACCESS_KEY)
    return undefined;
  return {
    accessKeyId: required('STORAGE_USER_ACCESS_KEY_ID'),
    secretAccessKey: required('STORAGE_USER_SECRET_ACCESS_KEY'),
  };
};

const s3 = createS3Client({
  endpoint: required('STORAGE_ENDPOINT'),
  region: required('STORAGE_REGION'),
  accessKeyId: required('STORAGE_ACCESS_KEY_ID'),
  secretAccessKey: required('STORAGE_SECRET_ACCESS_KEY'),
  userCredentials: userBucketCredentials(),
  forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === 'true',
  buckets: {
    system: required('STORAGE_BUCKET_SYSTEM'),
    user: required('STORAGE_BUCKET_USER'),
  },
});

export const storage = resolveAdapterForEnvironmentOrThrow<StorageClient>({
  default: s3,
});

export type {
  Bucket,
  CopyObjectInput,
  DeleteObjectInput,
  HeadObjectInput,
  HeadObjectResult,
  PresignGetInput,
  PresignGetResult,
  PresignPostInput,
  PresignPostResult,
  StorageClient,
  TagObjectInput,
} from '#/lib/storage/types';
