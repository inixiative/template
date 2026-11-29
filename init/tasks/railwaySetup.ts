import { ApiError } from '@inixiative/api-client';
import {
  connectRailwayServiceToGitHub,
  ensureInfisicalRailwayConnection,
  ensureInfisicalRailwaySync,
  ensureRailwayDatabase,
  ensureRailwayService,
  ensureRailwayServiceDomain,
  fetchRailwayProjectByName,
  railwayOperations,
} from '@inixiative/infra';
import { fetchRailwayEnvironments } from '../api/fetchRailwayEnvironments';
import { fetchRailwayServiceVolume } from '../api/fetchRailwayServiceVolume';
import { fetchRailwayVariableWhenSet } from '../api/fetchRailwayVariableWhenSet';
import { fetchSecretOrThrow } from '../api/fetchSecretOrThrow';
import { infisicalClient } from '../api/infisicalClient';
import { railwayClient } from '../api/railwayClient';
import { railwayUserToken } from '../api/railwayUserToken';
import { setSecretAsync } from '../api/setSecretAsync';
import { updateConfigField, updateConfigFields } from '../utils/configHelpers';
import { errorMessage } from '../utils/errorMessage';
import { explainSyncConflict } from '../utils/explainSyncConflict';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';
import {
  clearError,
  clearProgress,
  isComplete,
  markComplete,
  setError,
} from '../utils/progressTracking';

type SetupResult = {
  projectId: string;
  prodApiServiceId: string;
  stagingApiServiceId: string;
  prodWorkerServiceId: string;
  stagingWorkerServiceId: string;
  prodRedisServiceId: string;
  stagingRedisServiceId: string;
  prodApiUrl: string;
  stagingApiUrl: string;
  prodRedisUrl: string;
  stagingRedisUrl: string;
};

const RAILWAY_BUILD_COMMAND =
  'bun install --frozen-lockfile --ignore-scripts && bun run --cwd packages/db db:generate';
const API_SERVICE_CONFIG = {
  rootDirectory: '.',
  buildCommand: RAILWAY_BUILD_COMMAND,
  startCommand: 'bun run --cwd apps/api start',
};
const WORKER_SERVICE_CONFIG = {
  rootDirectory: '.',
  buildCommand: RAILWAY_BUILD_COMMAND,
  startCommand: 'bun run --cwd apps/api start:worker',
};

const connectServiceToGitHubAndVerify = async (
  serviceId: string,
  environmentId: string,
  githubRepo: string,
  organization: string,
  configProjectName: string,
): Promise<void> => {
  const fetchSourceRepo = async () =>
    (await railwayOperations['serviceInstances.read'](railwayClient, { serviceId, environmentId }))
      .sourceRepo;
  if (!(await fetchSourceRepo())) {
    await connectRailwayServiceToGitHub(railwayClient, {
      serviceId,
      environmentId,
      repo: githubRepo,
      branch: 'main',
    });
  }

  if (!(await fetchSourceRepo())) {
    throw new Error(
      'GitHub connection failed. Please ensure:\n' +
        '  1. Railway GitHub App is installed on your GitHub account\n' +
        '  2. Railway has access to the repository: ' +
        organization +
        '/' +
        configProjectName +
        '\n' +
        '  3. Visit https://github.com/settings/installations to grant access',
    );
  }
};

/**
 * Setup Railway infrastructure (API + Worker + Redis)
 */
export const setupRailway = async (
  selectedWorkspaceId: string,
  onStepComplete?: () => Promise<void>,
): Promise<SetupResult> => {
  try {
    const config = await fetchProjectConfig();
    const configProjectName = config.project.name;
    const infisicalProjectId = config.infisical.projectId;

    if (!infisicalProjectId) {
      throw new Error('Infisical project not configured. Run Infisical setup first.');
    }

    // Clear any previous error
    await clearError('railway');

    // Check if config is stale (project name changed since last setup)
    const isStale =
      config.railway.configProjectName && config.railway.configProjectName !== configProjectName;

    if (isStale) {
      // Clearing stale config (project name changed)
      await updateConfigField('railway', 'workspaceId', '');
      await updateConfigField('railway', 'projectId', '');
      await updateConfigField('railway', 'prodEnvironmentId', '');
      await updateConfigField('railway', 'stagingEnvironmentId', '');
      await updateConfigField('railway', 'prodApiServiceId', '');
      await updateConfigField('railway', 'stagingApiServiceId', '');
      await updateConfigField('railway', 'prodWorkerServiceId', '');
      await updateConfigField('railway', 'stagingWorkerServiceId', '');
      await updateConfigField('railway', 'prodRedisServiceId', '');
      await updateConfigField('railway', 'stagingRedisServiceId', '');
      await updateConfigField('railway', 'configProjectName', '');
      await clearProgress('railway');
    }

    // Variables to hold intermediate results
    let workspaceId = config.railway.workspaceId;
    let projectId = config.railway.projectId;
    let prodApiServiceId = config.railway.prodApiServiceId;
    let stagingApiServiceId = config.railway.stagingApiServiceId;
    let prodWorkerServiceId = config.railway.prodWorkerServiceId;
    let stagingWorkerServiceId = config.railway.stagingWorkerServiceId;
    let prodRedisServiceId = config.railway.prodRedisServiceId;
    let stagingRedisServiceId = config.railway.stagingRedisServiceId;
    let prodRedisVolumeId = config.railway.prodRedisVolumeId;
    let stagingRedisVolumeId = config.railway.stagingRedisVolumeId;

    // Feature gate: when features.staging.enabled is false, skip every staging
    // substep so we provision a single production environment only. Solo /
    // nonprofit projects often don't need a permanent staging env.
    const stagingEnabled = config.features.staging.enabled;

    // Step 1: Store workspace and mark selected
    if (!(await isComplete('railway', 'selectWorkspace'))) {
      workspaceId = selectedWorkspaceId;
      await updateConfigFields('railway', { workspaceId, configProjectName });
      await markComplete('railway', 'selectWorkspace');
      await onStepComplete?.();
    } else if (!workspaceId || !config.railway.configProjectName) {
      // Defensive: re-populate config values if they were lost
      workspaceId = selectedWorkspaceId || workspaceId;
      await updateConfigFields('railway', { workspaceId, configProjectName });
    }

    // Step 2: Store Railway user token in Infisical
    if (!(await isComplete('railway', 'storeRailwayToken'))) {
      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_USER_TOKEN',
        await railwayUserToken(),
      );
      await markComplete('railway', 'storeRailwayToken');
      await onStepComplete?.();
    }

    // Step 3: Create Railway project
    if (!(await isComplete('railway', 'createProject'))) {
      const project =
        (await fetchRailwayProjectByName(railwayClient, {
          workspaceId,
          name: configProjectName,
        })) ??
        (await railwayOperations['projects.create'](railwayClient, {
          workspaceId,
          name: configProjectName,
          defaultEnvironmentName: 'prod',
        }));
      projectId = project.id;

      await updateConfigField('railway', 'projectId', projectId);
      await markComplete('railway', 'createProject');
      await onStepComplete?.();
    }

    // Get existing environments first to check what needs to be created
    let environments = await fetchRailwayEnvironments(projectId);
    let prodEnv = environments.find((env) => env.name === 'prod');
    let stagingEnv = environments.find((env) => env.name === 'staging');

    // Step 3a: Ensure "prod" environment exists
    if (!(await isComplete('railway', 'ensureProdEnvironment'))) {
      const legacyProductionEnv = environments.find((env) => env.name === 'production');
      if (!prodEnv && legacyProductionEnv) {
        await railwayOperations['environments.rename'](railwayClient, {
          environmentId: legacyProductionEnv.id,
          name: 'prod',
        });
        environments = await fetchRailwayEnvironments(projectId);
        prodEnv = environments.find((env) => env.name === 'prod');
      }
      if (!prodEnv) {
        prodEnv = await railwayOperations['environments.create'](railwayClient, {
          projectId,
          name: 'prod',
        });
      }

      if (!prodEnv) {
        throw new Error('Prod environment not found. Check Railway dashboard and retry.');
      }

      await updateConfigField('railway', 'prodEnvironmentId', prodEnv.id);
      await markComplete('railway', 'ensureProdEnvironment');
      await onStepComplete?.();
    }

    // Step 3b: Store prod environment ID in Infisical
    if (!(await isComplete('railway', 'storeProdEnvironmentIdSecret'))) {
      if (!prodEnv) {
        throw new Error('Prod environment not found. Check Railway dashboard and retry.');
      }

      await setSecretAsync(infisicalProjectId, 'root', 'RAILWAY_PROD_ENVIRONMENT_ID', prodEnv.id);
      await markComplete('railway', 'storeProdEnvironmentIdSecret');
      await onStepComplete?.();
    }

    // Step 3c: Delete legacy "production" environment
    if (!(await isComplete('railway', 'deleteLegacyProductionEnvironment'))) {
      const productionEnv = environments.find((env) => env.name === 'production');
      if (productionEnv) {
        // why: main treated a failed delete of the leftover environment as already gone.
        await railwayOperations['environments.delete'](railwayClient, {
          environmentId: productionEnv.id,
        }).catch(() => undefined);
      }

      await markComplete('railway', 'deleteLegacyProductionEnvironment');
      await onStepComplete?.();

      environments = await fetchRailwayEnvironments(projectId);
      prodEnv = environments.find((env) => env.name === 'prod');
      stagingEnv = environments.find((env) => env.name === 'staging');
    }

    // Step 3d: Ensure "staging" environment exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingEnvironment'))) {
      if (!stagingEnv) {
        stagingEnv = await railwayOperations['environments.create'](railwayClient, {
          projectId,
          name: 'staging',
          sourceEnvironmentId: prodEnv?.id,
        });
      }

      if (!stagingEnv) {
        throw new Error('Staging environment not found. Check Railway dashboard and retry.');
      }

      await updateConfigField('railway', 'stagingEnvironmentId', stagingEnv.id);
      await markComplete('railway', 'ensureStagingEnvironment');
      await onStepComplete?.();
    }

    // Step 3e: Store staging environment ID in Infisical
    if (stagingEnabled && !(await isComplete('railway', 'storeStagingEnvironmentIdSecret'))) {
      if (!stagingEnv) {
        throw new Error('Staging environment not found. Check Railway dashboard and retry.');
      }

      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_STAGING_ENVIRONMENT_ID',
        stagingEnv.id,
      );
      await markComplete('railway', 'storeStagingEnvironmentIdSecret');
      await onStepComplete?.();
    }

    // Verify we have both environments
    if (!prodEnv) {
      throw new Error('Prod environment not found. Check Railway dashboard and retry.');
    }
    if (!stagingEnv) {
      throw new Error('Staging environment not found. Check Railway dashboard and retry.');
    }

    // Step 4: Ensure prod Redis service exists
    if (!(await isComplete('railway', 'ensureProdRedisService'))) {
      if (!prodRedisServiceId) {
        const prodRedis = await ensureRailwayDatabase(railwayClient, {
          projectId,
          environmentId: prodEnv.id,
          database: 'redis',
          name: `${configProjectName}-prod-redis`,
        });
        prodRedisServiceId = prodRedis.id;
        await updateConfigField('railway', 'prodRedisServiceId', prodRedisServiceId);
      }
      await markComplete('railway', 'ensureProdRedisService');
      await onStepComplete?.();
    }

    // Step 5: Capture prod Redis volume ID
    if (!(await isComplete('railway', 'captureProdRedisVolume'))) {
      if (!prodRedisVolumeId) {
        const volume = await fetchRailwayServiceVolume(
          projectId,
          `${configProjectName}-prod-redis`,
        );
        if (!volume) {
          throw new Error(
            'Prod Redis volume not found yet. Retry once Railway finishes provisioning.',
          );
        }

        prodRedisVolumeId = volume.id;
        await updateConfigField('railway', 'prodRedisVolumeId', prodRedisVolumeId);
      }
      await markComplete('railway', 'captureProdRedisVolume');
      await onStepComplete?.();
    }

    // Step 7: Rename prod Redis volume
    if (!(await isComplete('railway', 'renameProdRedisVolume'))) {
      if (!prodRedisVolumeId) {
        throw new Error('Prod Redis volume not found. Retry Railway setup.');
      }

      await railwayOperations['volumes.rename'](railwayClient, {
        volumeId: prodRedisVolumeId,
        name: `${configProjectName}-prod-redis-data`,
      });
      await markComplete('railway', 'renameProdRedisVolume');
      await onStepComplete?.();
    }

    // Step 8: Ensure staging Redis service exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingRedisService'))) {
      if (!stagingRedisServiceId) {
        const stagingRedis = await ensureRailwayDatabase(railwayClient, {
          projectId,
          environmentId: stagingEnv.id,
          database: 'redis',
          name: `${configProjectName}-staging-redis`,
        });
        stagingRedisServiceId = stagingRedis.id;
        await updateConfigField('railway', 'stagingRedisServiceId', stagingRedisServiceId);
      }
      await markComplete('railway', 'ensureStagingRedisService');
      await onStepComplete?.();
    }

    // Step 9: Capture staging Redis volume ID
    if (stagingEnabled && !(await isComplete('railway', 'captureStagingRedisVolume'))) {
      if (!stagingRedisVolumeId) {
        const volume = await fetchRailwayServiceVolume(
          projectId,
          `${configProjectName}-staging-redis`,
        );
        if (!volume) {
          throw new Error(
            'Staging Redis volume not found yet. Retry once Railway finishes provisioning.',
          );
        }

        stagingRedisVolumeId = volume.id;
        await updateConfigField('railway', 'stagingRedisVolumeId', stagingRedisVolumeId);
      }
      await markComplete('railway', 'captureStagingRedisVolume');
      await onStepComplete?.();
    }

    // Step 11: Rename staging Redis volume
    if (stagingEnabled && !(await isComplete('railway', 'renameStagingRedisVolume'))) {
      if (!stagingRedisVolumeId) {
        throw new Error('Staging Redis volume not found. Retry Railway setup.');
      }

      await railwayOperations['volumes.rename'](railwayClient, {
        volumeId: stagingRedisVolumeId,
        name: `${configProjectName}-staging-redis-data`,
      });
      await markComplete('railway', 'renameStagingRedisVolume');
      await onStepComplete?.();
    }

    // Step 12: Store prod Redis URL in Infisical
    if (!(await isComplete('railway', 'storeProdRedisUrl'))) {
      const prodRedisUrl = await fetchRailwayVariableWhenSet({
        projectId,
        environmentId: prodEnv.id,
        serviceId: prodRedisServiceId,
        names: ['REDIS_URL'],
        attempts: 60,
        delayMs: 2000,
      });
      await setSecretAsync(infisicalProjectId, 'prod', 'REDIS_URL', prodRedisUrl, '/api');
      await markComplete('railway', 'storeProdRedisUrl');
      await onStepComplete?.();
    }

    // Step 13: Store staging Redis URL in Infisical
    if (stagingEnabled && !(await isComplete('railway', 'storeStagingRedisUrl'))) {
      const stagingRedisUrl = await fetchRailwayVariableWhenSet({
        projectId,
        environmentId: stagingEnv.id,
        serviceId: stagingRedisServiceId,
        names: ['REDIS_URL'],
        attempts: 60,
        delayMs: 2000,
      });
      await setSecretAsync(infisicalProjectId, 'staging', 'REDIS_URL', stagingRedisUrl, '/api');
      await markComplete('railway', 'storeStagingRedisUrl');
      await onStepComplete?.();
    }

    // Step 11: Create Infisical Railway connection
    let connectionId = '';
    const fetchOrCreateRailwayConnectionId = async (): Promise<string> => {
      if (connectionId) {
        return connectionId;
      }

      const railwayWorkspaceToken = await fetchSecretOrThrow('RAILWAY_WORKSPACE_TOKEN', {
        projectId: infisicalProjectId,
        environment: 'root',
      }).catch((error: unknown) => {
        if (!(error instanceof ApiError) || error.code !== 'provider_not_found') throw error;
        throw new Error(
          'Railway workspace token not found. Create one at https://railway.com/account/tokens ' +
            'and add it to Infisical root environment as RAILWAY_WORKSPACE_TOKEN',
        );
      });
      const connection = await ensureInfisicalRailwayConnection(infisicalClient, {
        projectId: infisicalProjectId,
        name: `${configProjectName}-railway`,
        method: 'team-token',
        apiToken: railwayWorkspaceToken,
      });
      connectionId = connection.id;
      return connectionId;
    };

    const ensureServiceDeployment = async (
      serviceId: string,
      environmentId: string,
    ): Promise<void> => {
      const { latestDeployment } = await railwayOperations['serviceInstances.read'](railwayClient, {
        serviceId,
        environmentId,
      });
      if (!latestDeployment) {
        await railwayOperations['serviceInstances.deployLatestCommit'](railwayClient, {
          serviceId,
          environmentId,
        });
      }
    };

    if (!(await isComplete('railway', 'createInfisicalConnection'))) {
      connectionId = await fetchOrCreateRailwayConnectionId();
      await markComplete('railway', 'createInfisicalConnection');
      await onStepComplete?.();
    }

    // Check if we need to prompt for GitHub setup
    if (!(await isComplete('railway', 'promptedForGithub'))) {
      // Exit here to show GitHub prompt in UI
      // User will resume after confirming
      throw new Error('GITHUB_SETUP_REQUIRED');
    }

    // Clear the GITHUB_SETUP_REQUIRED error if it was set
    await clearError('railway');
    const githubRepo = `${config.project.organization}/${configProjectName}`;

    // Step 14: Ensure prod API service exists
    if (!(await isComplete('railway', 'ensureProdApiService'))) {
      if (!prodApiServiceId) {
        prodApiServiceId = await ensureRailwayService(railwayClient, {
          projectId,
          environmentId: prodEnv.id,
          name: `${configProjectName}-prod-api`,
        });
        await updateConfigField('railway', 'prodApiServiceId', prodApiServiceId);
      }
      await markComplete('railway', 'ensureProdApiService');
      await onStepComplete?.();
    }

    // Step 15: Store prod API service ID in Infisical
    if (!(await isComplete('railway', 'storeProdApiServiceIdSecret'))) {
      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_PROD_API_SERVICE_ID',
        prodApiServiceId,
      );
      await markComplete('railway', 'storeProdApiServiceIdSecret');
      await onStepComplete?.();
    }

    // Get connection ID once for all syncs
    const resolvedConnectionId = await fetchOrCreateRailwayConnectionId();

    // Step 16: Ensure prod API service sync before GitHub connect
    if (!(await isComplete('railway', 'createInfisicalSyncProd'))) {
      await ensureInfisicalRailwaySync(infisicalClient, {
        projectId: infisicalProjectId,
        connectionId: resolvedConnectionId,
        name: `${configProjectName}-prod-api-service-sync`,
        environment: 'prod',
        secretPath: '/api',
        destinationConfig: {
          projectId: projectId,
          projectName: configProjectName,
          environmentId: prodEnv.id,
          environmentName: 'prod',
          serviceId: prodApiServiceId,
          serviceName: `${configProjectName}-prod-api`,
        },
      }).catch(explainSyncConflict(`${configProjectName}-prod-api-service-sync`));
      await markComplete('railway', 'createInfisicalSyncProd');
      await onStepComplete?.();
    }

    // Step 17: Configure prod API service instance
    if (!(await isComplete('railway', 'configureProdApiService'))) {
      await railwayOperations['serviceInstances.update'](railwayClient, {
        serviceId: prodApiServiceId,
        environmentId: prodEnv.id,
        update: API_SERVICE_CONFIG,
      });
      await markComplete('railway', 'configureProdApiService');
      await onStepComplete?.();
    }

    // Step 18: Connect prod API to GitHub
    if (!(await isComplete('railway', 'connectProdApiGithub'))) {
      await connectServiceToGitHubAndVerify(
        prodApiServiceId,
        prodEnv.id,
        githubRepo,
        config.project.organization,
        configProjectName,
      );
      await markComplete('railway', 'connectProdApiGithub');
      await onStepComplete?.();
    }

    // Step 19: Ensure prod API deployment exists
    if (!(await isComplete('railway', 'ensureProdApiDeployment'))) {
      await ensureServiceDeployment(prodApiServiceId, prodEnv.id);
      await markComplete('railway', 'ensureProdApiDeployment');
      await onStepComplete?.();
    }

    // Step 20: Ensure staging API service exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingApiService'))) {
      if (!stagingApiServiceId) {
        stagingApiServiceId = await ensureRailwayService(railwayClient, {
          projectId,
          environmentId: stagingEnv.id,
          name: `${configProjectName}-staging-api`,
        });
        await updateConfigField('railway', 'stagingApiServiceId', stagingApiServiceId);
      }
      await markComplete('railway', 'ensureStagingApiService');
      await onStepComplete?.();
    }

    // Step 21: Store staging API service ID in Infisical
    if (stagingEnabled && !(await isComplete('railway', 'storeStagingApiServiceIdSecret'))) {
      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_STAGING_API_SERVICE_ID',
        stagingApiServiceId,
      );
      await markComplete('railway', 'storeStagingApiServiceIdSecret');
      await onStepComplete?.();
    }

    // Step 22: Ensure staging API service sync before GitHub connect
    if (stagingEnabled && !(await isComplete('railway', 'createInfisicalSyncStagingApi'))) {
      await ensureInfisicalRailwaySync(infisicalClient, {
        projectId: infisicalProjectId,
        connectionId: resolvedConnectionId,
        name: `${configProjectName}-staging-api-service-sync`,
        environment: 'staging',
        secretPath: '/api',
        destinationConfig: {
          projectId: projectId,
          projectName: configProjectName,
          environmentId: stagingEnv.id,
          environmentName: 'staging',
          serviceId: stagingApiServiceId,
          serviceName: `${configProjectName}-staging-api`,
        },
      }).catch(explainSyncConflict(`${configProjectName}-staging-api-service-sync`));
      await markComplete('railway', 'createInfisicalSyncStagingApi');
      await onStepComplete?.();
    }

    // Step 23: Configure staging API service instance
    if (stagingEnabled && !(await isComplete('railway', 'configureStagingApiService'))) {
      await railwayOperations['serviceInstances.update'](railwayClient, {
        serviceId: stagingApiServiceId,
        environmentId: stagingEnv.id,
        update: API_SERVICE_CONFIG,
      });
      await markComplete('railway', 'configureStagingApiService');
      await onStepComplete?.();
    }

    // Step 24: Connect staging API to GitHub
    if (stagingEnabled && !(await isComplete('railway', 'connectStagingApiGithub'))) {
      await connectServiceToGitHubAndVerify(
        stagingApiServiceId,
        stagingEnv.id,
        githubRepo,
        config.project.organization,
        configProjectName,
      );
      await markComplete('railway', 'connectStagingApiGithub');
      await onStepComplete?.();
    }

    // Step 25: Ensure staging API deployment exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingApiDeployment'))) {
      await ensureServiceDeployment(stagingApiServiceId, stagingEnv.id);
      await markComplete('railway', 'ensureStagingApiDeployment');
      await onStepComplete?.();
    }

    // Step 26: Store prod API URL in Infisical (creates domain if needed)
    if (!(await isComplete('railway', 'storeProdApiUrl'))) {
      const prodApiUrl = `https://${await ensureRailwayServiceDomain(railwayClient, {
        serviceId: prodApiServiceId,
        environmentId: prodEnv.id,
      })}`;
      await setSecretAsync(infisicalProjectId, 'prod', 'API_URL', prodApiUrl, '/');
      await setSecretAsync(infisicalProjectId, 'prod', 'VITE_API_URL', prodApiUrl, '/');
      await markComplete('railway', 'storeProdApiUrl');
      await onStepComplete?.();
    }

    // Step 27: Store staging API URL in Infisical (creates domain if needed)
    if (stagingEnabled && !(await isComplete('railway', 'storeStagingApiUrl'))) {
      const stagingApiUrl = `https://${await ensureRailwayServiceDomain(railwayClient, {
        serviceId: stagingApiServiceId,
        environmentId: stagingEnv.id,
      })}`;
      await setSecretAsync(infisicalProjectId, 'staging', 'API_URL', stagingApiUrl, '/');
      await setSecretAsync(infisicalProjectId, 'staging', 'VITE_API_URL', stagingApiUrl, '/');
      await markComplete('railway', 'storeStagingApiUrl');
      await onStepComplete?.();
    }

    // Step 28: Ensure prod Worker service exists
    if (!(await isComplete('railway', 'ensureProdWorkerService'))) {
      if (!prodWorkerServiceId) {
        prodWorkerServiceId = await ensureRailwayService(railwayClient, {
          projectId,
          environmentId: prodEnv.id,
          name: `${configProjectName}-prod-worker`,
        });
        await updateConfigField('railway', 'prodWorkerServiceId', prodWorkerServiceId);
      }
      await markComplete('railway', 'ensureProdWorkerService');
      await onStepComplete?.();
    }

    // Step 29: Store prod Worker service ID in Infisical
    if (!(await isComplete('railway', 'storeProdWorkerServiceIdSecret'))) {
      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_PROD_WORKER_SERVICE_ID',
        prodWorkerServiceId,
      );
      await markComplete('railway', 'storeProdWorkerServiceIdSecret');
      await onStepComplete?.();
    }

    // Step 30: Ensure prod Worker service sync before GitHub connect
    if (!(await isComplete('railway', 'createInfisicalSyncProdWorker'))) {
      await ensureInfisicalRailwaySync(infisicalClient, {
        projectId: infisicalProjectId,
        connectionId: resolvedConnectionId,
        name: `${configProjectName}-prod-worker-service-sync`,
        environment: 'prod',
        secretPath: '/api',
        destinationConfig: {
          projectId: projectId,
          projectName: configProjectName,
          environmentId: prodEnv.id,
          environmentName: 'prod',
          serviceId: prodWorkerServiceId,
          serviceName: `${configProjectName}-prod-worker`,
        },
      }).catch(explainSyncConflict(`${configProjectName}-prod-worker-service-sync`));
      await markComplete('railway', 'createInfisicalSyncProdWorker');
      await onStepComplete?.();
    }

    // Step 31: Configure prod Worker service instance
    if (!(await isComplete('railway', 'configureProdWorkerService'))) {
      await railwayOperations['serviceInstances.update'](railwayClient, {
        serviceId: prodWorkerServiceId,
        environmentId: prodEnv.id,
        update: WORKER_SERVICE_CONFIG,
      });
      await markComplete('railway', 'configureProdWorkerService');
      await onStepComplete?.();
    }

    // Step 32: Connect prod Worker to GitHub
    if (!(await isComplete('railway', 'connectProdWorkerGithub'))) {
      await connectServiceToGitHubAndVerify(
        prodWorkerServiceId,
        prodEnv.id,
        githubRepo,
        config.project.organization,
        configProjectName,
      );
      await markComplete('railway', 'connectProdWorkerGithub');
      await onStepComplete?.();
    }

    // Step 33: Ensure prod Worker deployment exists
    if (!(await isComplete('railway', 'ensureProdWorkerDeployment'))) {
      await ensureServiceDeployment(prodWorkerServiceId, prodEnv.id);
      await markComplete('railway', 'ensureProdWorkerDeployment');
      await onStepComplete?.();
    }

    // Step 34: Ensure staging Worker service exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingWorkerService'))) {
      if (!stagingWorkerServiceId) {
        stagingWorkerServiceId = await ensureRailwayService(railwayClient, {
          projectId,
          environmentId: stagingEnv.id,
          name: `${configProjectName}-staging-worker`,
        });
        await updateConfigField('railway', 'stagingWorkerServiceId', stagingWorkerServiceId);
      }
      await markComplete('railway', 'ensureStagingWorkerService');
      await onStepComplete?.();
    }

    // Step 35: Store staging Worker service ID in Infisical
    if (stagingEnabled && !(await isComplete('railway', 'storeStagingWorkerServiceIdSecret'))) {
      await setSecretAsync(
        infisicalProjectId,
        'root',
        'RAILWAY_STAGING_WORKER_SERVICE_ID',
        stagingWorkerServiceId,
      );
      await markComplete('railway', 'storeStagingWorkerServiceIdSecret');
      await onStepComplete?.();
    }

    // Step 36: Ensure staging Worker service sync before GitHub connect
    if (stagingEnabled && !(await isComplete('railway', 'createInfisicalSyncStagingWorker'))) {
      await ensureInfisicalRailwaySync(infisicalClient, {
        projectId: infisicalProjectId,
        connectionId: resolvedConnectionId,
        name: `${configProjectName}-staging-worker-service-sync`,
        environment: 'staging',
        secretPath: '/api',
        destinationConfig: {
          projectId: projectId,
          projectName: configProjectName,
          environmentId: stagingEnv.id,
          environmentName: 'staging',
          serviceId: stagingWorkerServiceId,
          serviceName: `${configProjectName}-staging-worker`,
        },
      }).catch(explainSyncConflict(`${configProjectName}-staging-worker-service-sync`));
      await markComplete('railway', 'createInfisicalSyncStagingWorker');
      await onStepComplete?.();
    }

    // Step 37: Configure staging Worker service instance
    if (stagingEnabled && !(await isComplete('railway', 'configureStagingWorkerService'))) {
      await railwayOperations['serviceInstances.update'](railwayClient, {
        serviceId: stagingWorkerServiceId,
        environmentId: stagingEnv.id,
        update: WORKER_SERVICE_CONFIG,
      });
      await markComplete('railway', 'configureStagingWorkerService');
      await onStepComplete?.();
    }

    // Step 38: Connect staging Worker to GitHub
    if (stagingEnabled && !(await isComplete('railway', 'connectStagingWorkerGithub'))) {
      await connectServiceToGitHubAndVerify(
        stagingWorkerServiceId,
        stagingEnv.id,
        githubRepo,
        config.project.organization,
        configProjectName,
      );
      await markComplete('railway', 'connectStagingWorkerGithub');
      await onStepComplete?.();
    }

    // Step 39: Ensure staging Worker deployment exists
    if (stagingEnabled && !(await isComplete('railway', 'ensureStagingWorkerDeployment'))) {
      await ensureServiceDeployment(stagingWorkerServiceId, stagingEnv.id);
      await markComplete('railway', 'ensureStagingWorkerDeployment');
      await onStepComplete?.();
    }

    // Fetch final URLs from Infisical (source of truth)
    const prodApiUrl = await fetchSecretOrThrow('API_URL', {
      projectId: infisicalProjectId,
      environment: 'prod',
      path: '/',
    });

    const stagingApiUrl = await fetchSecretOrThrow('API_URL', {
      projectId: infisicalProjectId,
      environment: 'staging',
      path: '/',
    });

    const prodRedisUrl = await fetchSecretOrThrow('REDIS_URL', {
      projectId: infisicalProjectId,
      environment: 'prod',
      path: '/api',
    });

    const stagingRedisUrl = await fetchSecretOrThrow('REDIS_URL', {
      projectId: infisicalProjectId,
      environment: 'staging',
      path: '/api',
    });

    return {
      projectId,
      prodApiServiceId,
      stagingApiServiceId,
      prodWorkerServiceId,
      stagingWorkerServiceId,
      prodRedisServiceId,
      stagingRedisServiceId,
      prodApiUrl,
      stagingApiUrl,
      prodRedisUrl,
      stagingRedisUrl,
    };
  } catch (error) {
    const errorMsg = errorMessage(error);
    if (errorMsg !== 'GITHUB_SETUP_REQUIRED') {
      await setError('railway', errorMsg);
    }
    throw error;
  }
};
