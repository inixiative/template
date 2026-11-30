import {
  ensureRailwayDatabase,
  fetchRailwayServiceVolume,
  railwayOperations,
} from '@inixiative/infra';
import { fetchRailwayVariableWhenSet } from '../api/fetchRailwayVariableWhenSet';
import { railwayClient } from '../api/railwayClient';
import { setSecretAsync } from '../api/setSecretAsync';
import { updateConfigField } from '../utils/configHelpers';
import { errorMessage } from '../utils/errorMessage';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';
import { clearError, isComplete, markComplete, setError } from '../utils/progressTracking';
import { retryWithTimeout } from '../utils/retry';

const fetchPostgresUrlWhenSet = (projectId: string, environmentId: string, serviceId: string) =>
  fetchRailwayVariableWhenSet({
    projectId,
    environmentId,
    serviceId,
    names: ['DATABASE_PRIVATE_URL', 'DATABASE_URL'],
    attempts: 60,
    delayMs: 5000,
  });

// volumeRetry: Railway populates the volume async after service creation.
const volumeRetry = (label: string) => ({
  maxRetries: 60,
  delayMs: 5000,
  retryCondition: (error: Error) => error.message.toLowerCase().includes('volume not found'),
  timeoutMessage: `${label} volume did not appear within 5 minutes`,
});

const fetchVolume = async (
  scope: { projectId: string; environmentId: string; serviceId: string },
  label: string,
): Promise<{ id: string; name: string }> => {
  const volume = await fetchRailwayServiceVolume(railwayClient, scope);
  if (!volume)
    throw new Error(`${label} volume not found yet. Retry once Railway finishes provisioning.`);
  return volume;
};

/**
 * Provision Railway-managed Postgres services (one per environment) named
 * `${project}-${env}-postgres`, capture + rename their data volumes
 * to `${project}-${env}-postgres-data`, then store DATABASE_URL in Infisical
 * at /api so the API + worker can connect.
 *
 * Mirrors the ensureRedis → captureVolume → renameVolume
 * pattern from railwaySetup.ts. Idempotent — re-runs skip completed steps.
 */
export const setupRailwayPostgres = async (onStepComplete?: () => Promise<void>): Promise<void> => {
  await clearError('railwayPostgres');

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

    let prodServiceId = config.railwayPostgres.prodServiceId;
    let prodVolumeId = config.railwayPostgres.prodVolumeId;
    let stagingServiceId = config.railwayPostgres.stagingServiceId;
    let stagingVolumeId = config.railwayPostgres.stagingVolumeId;

    // ─── PROD ────────────────────────────────────────────────────────────────

    if (!(await isComplete('railwayPostgres', 'ensureProdPostgresService'))) {
      if (!prodServiceId) {
        const pg = await ensureRailwayDatabase(railwayClient, {
          projectId,
          environmentId: prodEnvironmentId,
          database: 'postgres',
          name: `${project}-prod-postgres`,
        });
        prodServiceId = pg.id;
        await updateConfigField('railwayPostgres', 'prodServiceId', prodServiceId);
      }
      await markComplete('railwayPostgres', 'ensureProdPostgresService');
      await onStepComplete?.();
    }

    if (!(await isComplete('railwayPostgres', 'captureProdPostgresVolume'))) {
      if (!prodVolumeId) {
        const volume = await retryWithTimeout(
          () =>
            fetchVolume(
              { projectId, environmentId: prodEnvironmentId, serviceId: prodServiceId },
              'Prod Postgres',
            ),
          volumeRetry('Prod Postgres'),
        );
        prodVolumeId = volume.id;
        await updateConfigField('railwayPostgres', 'prodVolumeId', prodVolumeId);
      }
      await markComplete('railwayPostgres', 'captureProdPostgresVolume');
      await onStepComplete?.();
    }

    if (!(await isComplete('railwayPostgres', 'renameProdPostgresVolume'))) {
      if (!prodVolumeId) throw new Error('Prod Postgres volume ID missing');
      await railwayOperations['volumes.rename'](railwayClient, {
        volumeId: prodVolumeId,
        name: `${project}-prod-postgres-data`,
      });
      await markComplete('railwayPostgres', 'renameProdPostgresVolume');
      await onStepComplete?.();
    }

    if (!(await isComplete('railwayPostgres', 'storeProdPostgresUrl'))) {
      if (!prodServiceId) throw new Error('Prod Postgres service ID missing');
      const url = await fetchPostgresUrlWhenSet(projectId, prodEnvironmentId, prodServiceId);
      await setSecretAsync(infisicalProjectId, 'prod', 'DATABASE_URL', url, '/api');
      await markComplete('railwayPostgres', 'storeProdPostgresUrl');
      await onStepComplete?.();
    }

    // ─── STAGING (gated on features.staging.enabled) ─────────────────────────

    if (stagingEnabled && !(await isComplete('railwayPostgres', 'ensureStagingPostgresService'))) {
      if (!stagingEnvironmentId)
        throw new Error('Staging env missing despite staging being enabled');
      if (!stagingServiceId) {
        const pg = await ensureRailwayDatabase(railwayClient, {
          projectId,
          environmentId: stagingEnvironmentId,
          database: 'postgres',
          name: `${project}-staging-postgres`,
        });
        stagingServiceId = pg.id;
        await updateConfigField('railwayPostgres', 'stagingServiceId', stagingServiceId);
      }
      await markComplete('railwayPostgres', 'ensureStagingPostgresService');
      await onStepComplete?.();
    }

    if (stagingEnabled && !(await isComplete('railwayPostgres', 'captureStagingPostgresVolume'))) {
      if (!stagingVolumeId) {
        const volume = await retryWithTimeout(
          () =>
            fetchVolume(
              { projectId, environmentId: stagingEnvironmentId, serviceId: stagingServiceId },
              'Staging Postgres',
            ),
          volumeRetry('Staging Postgres'),
        );
        stagingVolumeId = volume.id;
        await updateConfigField('railwayPostgres', 'stagingVolumeId', stagingVolumeId);
      }
      await markComplete('railwayPostgres', 'captureStagingPostgresVolume');
      await onStepComplete?.();
    }

    if (stagingEnabled && !(await isComplete('railwayPostgres', 'renameStagingPostgresVolume'))) {
      if (!stagingVolumeId) throw new Error('Staging Postgres volume ID missing');
      await railwayOperations['volumes.rename'](railwayClient, {
        volumeId: stagingVolumeId,
        name: `${project}-staging-postgres-data`,
      });
      await markComplete('railwayPostgres', 'renameStagingPostgresVolume');
      await onStepComplete?.();
    }

    if (stagingEnabled && !(await isComplete('railwayPostgres', 'storeStagingPostgresUrl'))) {
      if (!stagingServiceId) throw new Error('Staging Postgres service ID missing');
      if (!stagingEnvironmentId)
        throw new Error('Staging env missing despite staging being enabled');
      const url = await fetchPostgresUrlWhenSet(projectId, stagingEnvironmentId, stagingServiceId);
      await setSecretAsync(infisicalProjectId, 'staging', 'DATABASE_URL', url, '/api');
      await markComplete('railwayPostgres', 'storeStagingPostgresUrl');
      await onStepComplete?.();
    }

    await updateConfigField('railwayPostgres', 'configProjectName', config.project.name);
  } catch (error) {
    const message = errorMessage(error, String(error));
    await setError('railwayPostgres', message);
    throw error;
  }
};
