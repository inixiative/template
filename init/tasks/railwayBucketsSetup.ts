import type { ApiError } from '@inixiative/api-client';
import {
  ensureRailwayBucket,
  ensureRailwayBucketInstance,
  railwayOperations,
} from '@inixiative/infra';
import { railwayClient } from '../api/railwayClient';
import { setSecretAsync } from '../api/setSecretAsync';
import { updateConfigField } from '../utils/configHelpers';
import { errorMessage } from '../utils/errorMessage';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';
import { clearError, isComplete, markComplete, setError } from '../utils/progressTracking';

const bucketProvisioningRetry = {
  attempts: 20,
  retryOn: (error: ApiError) =>
    error.code === 'provider_temporarily_unavailable' || error.code === 'provider_rate_limited',
  delayMs: () => 3000,
};

const credentialsRetry = {
  attempts: 60,
  retryOn: (error: ApiError) => error.code === 'provider_temporarily_unavailable',
  delayMs: () => 5000,
};

const ensureBucket = (projectId: string, name: string) =>
  ensureRailwayBucket(railwayClient, { projectId, name }, { retry: bucketProvisioningRetry });

const fetchBucketCredentials = (bucketId: string, environmentId: string, projectId: string) =>
  railwayOperations['bucketCredentials.read'](
    railwayClient,
    { bucketId, environmentId, projectId },
    { retry: credentialsRetry },
  );

const writeBucketCredentials = async (
  infisicalProjectId: string,
  infisicalEnvironment: 'prod' | 'staging',
  systemBucketId: string,
  userBucketId: string,
  railwayEnvironmentId: string,
  railwayProjectId: string,
): Promise<void> => {
  await ensureRailwayBucketInstance(railwayClient, {
    bucketId: systemBucketId,
    environmentId: railwayEnvironmentId,
  });
  await ensureRailwayBucketInstance(railwayClient, {
    bucketId: userBucketId,
    environmentId: railwayEnvironmentId,
  });
  const system = await fetchBucketCredentials(
    systemBucketId,
    railwayEnvironmentId,
    railwayProjectId,
  );
  const user = await fetchBucketCredentials(userBucketId, railwayEnvironmentId, railwayProjectId);

  if (
    system.endpoint !== user.endpoint ||
    system.region !== user.region ||
    system.urlStyle !== user.urlStyle
  ) {
    throw new Error('Storage buckets require matching endpoint, region and URL style');
  }
  const forcePathStyle = system.urlStyle?.toLowerCase() === 'path' ? 'true' : 'false';

  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_ENDPOINT',
    system.endpoint,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_REGION',
    system.region,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_ACCESS_KEY_ID',
    system.accessKeyId,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_SECRET_ACCESS_KEY',
    system.secretAccessKey,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_FORCE_PATH_STYLE',
    forcePathStyle,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_BUCKET_SYSTEM',
    system.bucket,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_BUCKET_USER',
    user.bucket,
    '/api',
  );
  if (system.accessKeyId === user.accessKeyId && system.secretAccessKey === user.secretAccessKey)
    return;
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_USER_ACCESS_KEY_ID',
    user.accessKeyId,
    '/api',
  );
  await setSecretAsync(
    infisicalProjectId,
    infisicalEnvironment,
    'STORAGE_USER_SECRET_ACCESS_KEY',
    user.secretAccessKey,
    '/api',
  );
};

/**
 * Provision Railway-managed Buckets (S3-compatible storage).
 *
 * Uses Railway's undocumented but functional GraphQL API:
 *   - bucketCreate(input: BucketCreateInput!) — creates a project-level bucket
 *   - project(id) { buckets { id name } } — lists existing buckets for idempotency
 *   - bucketS3Credentials(bucketId, environmentId, projectId) — per-env S3 credentials
 *
 * Creates 4 buckets per project for full segregation (system/user × prod/staging):
 *   ${project}-prod-system, ${project}-prod-user
 *   ${project}-staging-system, ${project}-staging-user  (if staging enabled)
 *
 * Writes per-environment STORAGE_* secrets to Infisical at /api.
 * Idempotent — re-runs skip completed steps and reuse existing buckets.
 */
export const setupRailwayBuckets = async (onStepComplete?: () => Promise<void>): Promise<void> => {
  await clearError('railwayBuckets');

  try {
    const config = await fetchProjectConfig();
    const { projectId, prodEnvironmentId, stagingEnvironmentId } = config.railway;
    const infisicalProjectId = config.infisical.projectId;
    const stagingEnabled = config.features.staging.enabled;
    const project = config.project.name;

    if (!projectId) throw new Error('Railway project not configured. Run Railway Setup first.');
    if (!prodEnvironmentId)
      throw new Error('Railway prod environment missing. Re-run Railway Setup.');
    if (!infisicalProjectId)
      throw new Error('Infisical not configured. Run Infisical Setup first.');

    let prodSystemBucketId = config.railwayBuckets.prodSystemServiceId;
    let prodUserBucketId = config.railwayBuckets.prodUserServiceId;
    let stagingSystemBucketId = config.railwayBuckets.stagingSystemServiceId;
    let stagingUserBucketId = config.railwayBuckets.stagingUserServiceId;

    // ─── PROD ────────────────────────────────────────────────────────────────

    if (!(await isComplete('railwayBuckets', 'ensureProdSystemBucket'))) {
      if (!prodSystemBucketId) {
        const bucket = await ensureBucket(projectId, `${project}-prod-system`);
        prodSystemBucketId = bucket.id;
        await updateConfigField('railwayBuckets', 'prodSystemServiceId', prodSystemBucketId);
      }
      await markComplete('railwayBuckets', 'ensureProdSystemBucket');
      await onStepComplete?.();
    }

    if (!(await isComplete('railwayBuckets', 'ensureProdUserBucket'))) {
      if (!prodUserBucketId) {
        const bucket = await ensureBucket(projectId, `${project}-prod-user`);
        prodUserBucketId = bucket.id;
        await updateConfigField('railwayBuckets', 'prodUserServiceId', prodUserBucketId);
      }
      await markComplete('railwayBuckets', 'ensureProdUserBucket');
      await onStepComplete?.();
    }

    if (!(await isComplete('railwayBuckets', 'storeProdCredentials'))) {
      if (!prodSystemBucketId || !prodUserBucketId) throw new Error('Prod bucket IDs missing');
      await writeBucketCredentials(
        infisicalProjectId,
        'prod',
        prodSystemBucketId,
        prodUserBucketId,
        prodEnvironmentId,
        projectId,
      );
      await markComplete('railwayBuckets', 'storeProdCredentials');
      await onStepComplete?.();
    }

    // ─── STAGING (gated on features.staging.enabled) ─────────────────────────

    if (stagingEnabled && !(await isComplete('railwayBuckets', 'ensureStagingSystemBucket'))) {
      if (!stagingEnvironmentId)
        throw new Error('Staging env missing despite staging being enabled');
      if (!stagingSystemBucketId) {
        const bucket = await ensureBucket(projectId, `${project}-staging-system`);
        stagingSystemBucketId = bucket.id;
        await updateConfigField('railwayBuckets', 'stagingSystemServiceId', stagingSystemBucketId);
      }
      await markComplete('railwayBuckets', 'ensureStagingSystemBucket');
      await onStepComplete?.();
    }

    if (stagingEnabled && !(await isComplete('railwayBuckets', 'ensureStagingUserBucket'))) {
      if (!stagingUserBucketId) {
        const bucket = await ensureBucket(projectId, `${project}-staging-user`);
        stagingUserBucketId = bucket.id;
        await updateConfigField('railwayBuckets', 'stagingUserServiceId', stagingUserBucketId);
      }
      await markComplete('railwayBuckets', 'ensureStagingUserBucket');
      await onStepComplete?.();
    }

    if (stagingEnabled && !(await isComplete('railwayBuckets', 'storeStagingCredentials'))) {
      if (!stagingSystemBucketId || !stagingUserBucketId)
        throw new Error('Staging bucket IDs missing');
      if (!stagingEnvironmentId)
        throw new Error('Staging env missing despite staging being enabled');
      await writeBucketCredentials(
        infisicalProjectId,
        'staging',
        stagingSystemBucketId,
        stagingUserBucketId,
        stagingEnvironmentId,
        projectId,
      );
      await markComplete('railwayBuckets', 'storeStagingCredentials');
      await onStepComplete?.();
    }

    await updateConfigField('railwayBuckets', 'configProjectName', config.project.name);
  } catch (error) {
    const message = errorMessage(error, String(error));
    await setError('railwayBuckets', message);
    throw error;
  }
};
