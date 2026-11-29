import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { infisicalRecorder } from '../../api/infisicalRecorder';
import { railwayRecorder } from '../../api/railwayRecorder';
import { createMockConfig, defaultConfig } from '../../tests/mocks';
import type { ProjectConfig } from '../../utils/fetchProjectConfig';

const config = createMockConfig();

const cloneDefaultConfig = (): ProjectConfig => structuredClone(defaultConfig);

const clearQueues = () => {
  railwayRecorder.clearQueues();
  infisicalRecorder.clearQueues();
  config.clearAll();
};

config.install();

describe('Railway Buckets Resume Scenario', () => {
  beforeEach(() => {
    clearQueues();
    const base = cloneDefaultConfig();
    config.setConfig({
      ...base,
      features: { ...base.features, staging: { enabled: false } },
      railway: {
        ...base.railway,
        projectId: 'project-123',
        prodEnvironmentId: 'env-prod-123',
      },
      railwayBuckets: {
        ...base.railwayBuckets,
        prodSystemServiceId: 'bucket-system-123',
        prodUserServiceId: 'bucket-user-123',
      },
    });
    config.markComplete('railwayBuckets', ['ensureProdSystemBucket', 'ensureProdUserBucket']);
  });

  afterEach(clearQueues);

  test('waits for credentials Railway has not made yet, then stores both buckets', async () => {
    railwayRecorder.queueMany('http', [
      'environmentConfig.read.bucketsCreated',
      'environmentConfig.read.bucketsCreated',
      'bucketCredentials.read.notReady',
      'bucketCredentials.read.systemBucket',
      'bucketCredentials.read.userBucket',
    ]);
    infisicalRecorder.queueMany(
      'http',
      Array.from({ length: 7 }, () => 'secrets.set.ok'),
    );

    const { setupRailwayBuckets } = await import(`../railwayBucketsSetup?real=${Date.now()}`);
    await setupRailwayBuckets();

    expect(config.mocks.markComplete).toHaveBeenCalledWith(
      'railwayBuckets',
      'storeProdCredentials',
    );
    expect(railwayRecorder.isQueueEmpty()).toBe(true);
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});
