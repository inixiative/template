import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { infisicalRecorder } from '../../api/infisicalRecorder';
import { railwayRecorder } from '../../api/railwayRecorder';
import { createMockConfig, createMockSystem, defaultConfig } from '../../tests/mocks';
import type { ProjectConfig } from '../../utils/fetchProjectConfig';

const config = createMockConfig();
const system = createMockSystem();

const cloneDefaultConfig = (): ProjectConfig => structuredClone(defaultConfig);
const liveProjectName = process.env.PROJECT_NAME ?? cloneDefaultConfig().project.name;
const liveWorkspaceId = process.env.RAILWAY_WORKSPACE_ID ?? 'workspace-123';
const liveProjectId = process.env.RAILWAY_PROJECT_ID ?? 'project-123';
const liveProdEnvironmentId = process.env.RAILWAY_PROD_ENVIRONMENT_ID ?? 'env-prod-123';
const liveStagingEnvironmentId = process.env.RAILWAY_STAGING_ENVIRONMENT_ID ?? 'env-staging-123';
const liveProdApiServiceId = process.env.RAILWAY_PROD_API_SERVICE_ID ?? 'api-prod-123';
const liveStagingApiServiceId = process.env.RAILWAY_STAGING_API_SERVICE_ID ?? 'api-staging-123';
const liveProdWorkerServiceId = process.env.RAILWAY_PROD_WORKER_SERVICE_ID ?? 'worker-prod-123';
const liveStagingWorkerServiceId =
  process.env.RAILWAY_STAGING_WORKER_SERVICE_ID ?? 'worker-staging-123';
const liveProdRedisServiceId = process.env.RAILWAY_PROD_REDIS_SERVICE_ID ?? 'redis-prod-123';
const liveStagingRedisServiceId =
  process.env.RAILWAY_STAGING_REDIS_SERVICE_ID ?? 'redis-staging-123';
const liveProdRedisVolumeId = process.env.RAILWAY_PROD_REDIS_VOLUME_ID ?? 'volume-prod-123';
const liveStagingRedisVolumeId =
  process.env.RAILWAY_STAGING_REDIS_VOLUME_ID ?? 'volume-staging-123';

const seedRailwayResumeState = (missingActions: string[]) => {
  config.setConfig({
    ...cloneDefaultConfig(),
    project: {
      ...cloneDefaultConfig().project,
      progress: {
        renameOrg: true,
        updatePackages: true,
        updateImports: true,
        updateReadme: true,
        updateTsconfigs: true,
        updateEnvFiles: true,
        cleanInstall: true,
        setup: true,
      },
    },
    infisical: {
      ...cloneDefaultConfig().infisical,
      projectId: process.env.INFISICAL_PROJECT_ID ?? 'infisical-proj-id-000',
    },
    railway: {
      ...cloneDefaultConfig().railway,
      workspaceId: liveWorkspaceId,
      projectId: liveProjectId,
      prodEnvironmentId: liveProdEnvironmentId,
      stagingEnvironmentId: liveStagingEnvironmentId,
      prodApiServiceId: liveProdApiServiceId,
      stagingApiServiceId: liveStagingApiServiceId,
      prodWorkerServiceId: liveProdWorkerServiceId,
      stagingWorkerServiceId: liveStagingWorkerServiceId,
      prodRedisServiceId: liveProdRedisServiceId,
      stagingRedisServiceId: liveStagingRedisServiceId,
      prodRedisVolumeId: liveProdRedisVolumeId,
      stagingRedisVolumeId: liveStagingRedisVolumeId,
      configProjectName: liveProjectName,
    },
  });

  config.markComplete(
    'railway',
    Object.keys(defaultConfig.railway.progress).filter((key) => !missingActions.includes(key)),
  );

  // the environment list runs on every setup
  railwayRecorder.queue('http', 'environments.list.default');
};

/** The workspace token read and the existing Infisical connection, before the service syncs */
const queueRailwayConnection = () => {
  infisicalRecorder.queueMany('http', ['secrets.read.masked', 'railwayConnections.list.existing']);
};

/** The four secret reads the final return block makes */
const queueFinalGetSecrets = () => {
  infisicalRecorder.queueMany('http', [
    'secrets.read.masked',
    'secrets.read.masked',
    'secrets.read.redisUrl',
    'secrets.read.redisUrl',
  ]);
};

const clearQueues = () => {
  railwayRecorder.clearQueues();
  infisicalRecorder.clearQueues();
  config.clearAll();
  system.clearAll();
};

config.install();
system.install();

describe('Railway Resume Scenario', () => {
  beforeEach(() => {
    clearQueues();

    seedRailwayResumeState(['storeStagingRedisUrl']);
    // Railway's rendered variables come from the CLI (the API reads them unrendered)
    system.stubExec('railway variables list', {
      stdout: JSON.stringify({ REDIS_URL: 'redis://MASKED:MASKED@redis.railway.internal:6379' }),
    });
    infisicalRecorder.queue('http', 'secrets.set.ok');
    queueRailwayConnection();
    queueFinalGetSecrets();
  });

  afterEach(clearQueues);

  test('resumes only the missing staging Redis URL step', async () => {
    const { setupRailway } = await import(`../railwaySetup?real=${Date.now()}`);

    const result = await setupRailway(liveWorkspaceId);

    expect(config.mocks.markComplete).toHaveBeenCalledWith('railway', 'storeStagingRedisUrl');
    expect(config.mocks.markComplete).not.toHaveBeenCalledWith('railway', 'storeProdRedisUrl');

    expect(result.prodRedisUrl).toEqual(expect.any(String));
    expect(result.stagingRedisUrl).toEqual(expect.any(String));

    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
    expect(railwayRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);

  test('resumes only the missing prod API deployment step', async () => {
    clearQueues();

    seedRailwayResumeState(['ensureProdApiDeployment']);
    queueRailwayConnection();
    railwayRecorder.queueMany('http', [
      'serviceInstances.read.noDeployment',
      'serviceInstances.deployLatestCommit.ok',
    ]);
    queueFinalGetSecrets();

    const { setupRailway } = await import(`../railwaySetup?real=${Date.now()}`);

    const result = await setupRailway(liveWorkspaceId);

    expect(config.mocks.markComplete).toHaveBeenCalledWith('railway', 'ensureProdApiDeployment');
    expect(config.mocks.markComplete).not.toHaveBeenCalledWith(
      'railway',
      'ensureStagingApiDeployment',
    );

    expect(result.prodApiUrl).toEqual(expect.any(String));
    expect(result.stagingApiUrl).toEqual(expect.any(String));

    // every cassette consumed: the deployment was made and no secret was written
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
    expect(railwayRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});
