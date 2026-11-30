/**
 * @atlas
 * @kind client
 * @partOf infrastructure:storage
 * @uses none
 */
import { Readable } from 'node:stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  GetObjectTaggingCommand,
  HeadObjectCommand,
  PutObjectCommand,
  PutObjectTaggingCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { mapKeys } from 'lodash-es';
import type {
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

const DEFAULT_EXPIRES_SECONDS = 900;

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  userCredentials?: { accessKeyId: string; secretAccessKey: string };
  forcePathStyle: boolean;
  buckets: { system: string; user: string };
};

const tagQuery = (tagSet: { Key?: string; Value?: string }[] | undefined) => {
  if (!tagSet?.length) return undefined;
  return new URLSearchParams(
    tagSet.map(({ Key, Value }): [string, string] => [Key ?? '', Value ?? '']),
  ).toString();
};

const makeS3Clients = (config: S3StorageConfig) => {
  const systemCredentials = {
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  };
  const createS3ClientWithCredentials = (credentials: typeof systemCredentials) =>
    new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials,
      forcePathStyle: config.forcePathStyle,
    });
  const system = createS3ClientWithCredentials(systemCredentials);
  const userCredentials = config.userCredentials;
  if (!userCredentials) return { system, user: system, separateCredentials: false };
  if (
    userCredentials.accessKeyId === config.accessKeyId &&
    userCredentials.secretAccessKey === config.secretAccessKey
  )
    return { system, user: system, separateCredentials: false };
  return {
    system,
    user: createS3ClientWithCredentials(userCredentials),
    separateCredentials: true,
  };
};

export const createS3Client = (config: S3StorageConfig): StorageClient => {
  const clients = makeS3Clients(config);
  const forBucket = (bucket: Bucket) => clients[bucket];

  const resolveBucket = (bucket: Bucket): string => config.buckets[bucket];

  const presignPost = async (input: PresignPostInput): Promise<PresignPostResult> => {
    const expires = input.expiresInSeconds ?? DEFAULT_EXPIRES_SECONDS;
    const metadataFields = mapKeys(input.metadata ?? {}, (_v, k) => `x-amz-meta-${k}`);
    const { url, fields } = await createPresignedPost(forBucket(input.bucket), {
      Bucket: resolveBucket(input.bucket),
      Key: input.key,
      Conditions: [
        ['content-length-range', input.contentLengthRange[0], input.contentLengthRange[1]],
        ['eq', '$Content-Type', input.contentType],
      ],
      Fields: { 'Content-Type': input.contentType, ...metadataFields },
      Expires: expires,
    });
    return { url, fields, expiresAt: new Date(Date.now() + expires * 1000) };
  };

  const presignGet = async (input: PresignGetInput): Promise<PresignGetResult> => {
    const expires = input.expiresInSeconds ?? DEFAULT_EXPIRES_SECONDS;
    const command = new GetObjectCommand({
      Bucket: resolveBucket(input.bucket),
      Key: input.key,
    });
    const url = await getSignedUrl(forBucket(input.bucket), command, { expiresIn: expires });
    return { url, expiresAt: new Date(Date.now() + expires * 1000) };
  };

  const headObject = async (input: HeadObjectInput): Promise<HeadObjectResult | null> => {
    try {
      const result = await forBucket(input.bucket).send(
        new HeadObjectCommand({
          Bucket: resolveBucket(input.bucket),
          Key: input.key,
        }),
      );
      return {
        size: result.ContentLength ?? 0,
        contentType: result.ContentType ?? 'application/octet-stream',
        etag: result.ETag ?? '',
        metadata: result.Metadata ?? {},
      };
    } catch (err) {
      if (err instanceof Error && (err.name === 'NotFound' || err.name === 'NoSuchKey'))
        return null;
      throw err;
    }
  };

  const copyObject = async (input: CopyObjectInput): Promise<void> => {
    // why: S3 CopyObject runs as one credential, which cannot read a bucket keyed by another.
    if (clients.separateCredentials && input.sourceBucket !== input.targetBucket) {
      const tags = await forBucket(input.sourceBucket).send(
        new GetObjectTaggingCommand({
          Bucket: resolveBucket(input.sourceBucket),
          Key: input.sourceKey,
        }),
      );
      const source = await forBucket(input.sourceBucket).send(
        new GetObjectCommand({
          Bucket: resolveBucket(input.sourceBucket),
          Key: input.sourceKey,
        }),
      );
      try {
        await forBucket(input.targetBucket).send(
          new PutObjectCommand({
            Bucket: resolveBucket(input.targetBucket),
            Key: input.targetKey,
            Body: source.Body,
            ContentLength: source.ContentLength,
            ContentType: source.ContentType,
            Metadata: source.Metadata,
            CacheControl: source.CacheControl,
            ContentDisposition: source.ContentDisposition,
            ContentEncoding: source.ContentEncoding,
            ContentLanguage: source.ContentLanguage,
            Tagging: tagQuery(tags.TagSet),
          }),
        );
      } finally {
        if (source.Body instanceof Readable) source.Body.destroy();
      }
      return;
    }
    await forBucket(input.targetBucket).send(
      new CopyObjectCommand({
        Bucket: resolveBucket(input.targetBucket),
        Key: input.targetKey,
        CopySource: `${resolveBucket(input.sourceBucket)}/${input.sourceKey}`,
      }),
    );
  };

  const deleteObject = async (input: DeleteObjectInput): Promise<void> => {
    await forBucket(input.bucket).send(
      new DeleteObjectCommand({
        Bucket: resolveBucket(input.bucket),
        Key: input.key,
      }),
    );
  };

  const tagObject = async (input: TagObjectInput): Promise<void> => {
    await forBucket(input.bucket).send(
      new PutObjectTaggingCommand({
        Bucket: resolveBucket(input.bucket),
        Key: input.key,
        Tagging: {
          TagSet: Object.entries(input.tags).map(([Key, Value]) => ({ Key, Value })),
        },
      }),
    );
  };

  return { presignPost, presignGet, headObject, copyObject, deleteObject, tagObject };
};
