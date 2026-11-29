import { ApiError } from '@inixiative/api-client';
import {
  createPlanetScaleRoleWhenBranchReady,
  ensurePlanetScaleBranch,
  ensurePlanetScaleDatabase,
  planetscaleRoleConnectionUrl,
  renamePlanetScaleBranch,
} from '@inixiative/infra';
import { makePlanetScaleServiceClient } from '../api/makePlanetScaleServiceClient';
import { errorMessage } from '../utils/errorMessage';
import { execFileAsync } from '../utils/exec';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';

/**
 * Initialize Prisma migration table in the database
 * Uses Bun script with Prisma client to connect and create table
 */
const initPrismaMigrationTable = async (connectionString: string): Promise<void> => {
  try {
    await execFileAsync('bun', ['--cwd', 'packages/db', 'scripts/initMigrationTable.ts'], {
      encoding: 'utf-8',
      timeout: 30000,
      env: { ...process.env, DATABASE_URL: connectionString },
    });
  } catch (error) {
    throw new Error(
      `Failed to initialize Prisma migration table: ${errorMessage(error, String(error))}`,
    );
  }
};

import { fetchSecretOrThrow } from '../api/fetchSecretOrThrow';
import { setSecretAsync } from '../api/setSecretAsync';
import { updateConfigField } from '../utils/configHelpers';
import {
  clearError,
  clearProgress,
  isComplete,
  markComplete,
  setError,
} from '../utils/progressTracking';
import { retryWithTimeout } from '../utils/retry';

type SetupResult = {
  databaseName: string;
  productionBranch: {
    name: string;
    connectionString: string;
  };
  stagingBranch: {
    name: string;
    connectionString: string;
  };
};

/**
 * Callback for reporting step progress.
 * Called with no args when a step completes (triggers config re-read).
 * Called with an action string to update the active action label shown in the UI.
 */
export type StepCallback = (action?: string) => Promise<void>;

/**
 * Setup PlanetScale database with branching
 */
export const setupPlanetScale = async (
  selectedOrgName: string,
  onStepComplete?: StepCallback,
): Promise<SetupResult> => {
  try {
    const config = await fetchProjectConfig();
    const configProjectName = config.project.name;
    const databaseName = configProjectName; // Use project name as database name
    const infisicalProjectId = config.infisical.projectId;

    if (!infisicalProjectId) {
      throw new Error('Infisical project not configured. Run Infisical setup first.');
    }

    // Clear any previous error
    await clearError('planetscale');

    // Check if config is stale (project name changed since last setup)
    const isStale =
      config.planetscale.configProjectName &&
      config.planetscale.configProjectName !== configProjectName;

    if (isStale) {
      // Clearing stale config (project name changed)
      await updateConfigField('planetscale', 'organization', '');
      await updateConfigField('planetscale', 'database', '');
      await updateConfigField('planetscale', 'tokenId', '');
      await updateConfigField('planetscale', 'configProjectName', '');
      await clearProgress('planetscale');
    }

    // Variables to hold intermediate results
    let organization = config.planetscale.organization;
    const region = config.planetscale.region;

    // Step 0: Store organization and mark selected
    if (!(await isComplete('planetscale', 'selectOrg'))) {
      organization = selectedOrgName;
      await updateConfigField('planetscale', 'organization', organization);
      await updateConfigField('planetscale', 'configProjectName', configProjectName);
      await markComplete('planetscale', 'selectOrg');
      await onStepComplete?.();
    }

    // Step 0.5: Region selection (handled by view - just check if complete)
    if (!(await isComplete('planetscale', 'selectRegion'))) {
      throw new Error('Region required but not provided. Please restart setup.');
    }

    // Step 1: Service token (handled by view - just skip if already complete)
    // Token is prompted in the view and stored before this function is called
    if (
      !(await isComplete('planetscale', 'recordTokenId')) ||
      !(await isComplete('planetscale', 'storeOrganizationSecret')) ||
      !(await isComplete('planetscale', 'storeRegionSecret')) ||
      !(await isComplete('planetscale', 'storeTokenIdSecret')) ||
      !(await isComplete('planetscale', 'storeTokenSecret'))
    ) {
      throw new Error('Service token required but not provided. Please restart setup.');
    }

    const planetscale = await makePlanetScaleServiceClient(infisicalProjectId);

    // why: PS-5 is single-node (non-HA); run `pscale database upgrade-plan --plan multi` before launch.
    if (!(await isComplete('planetscale', 'createDB'))) {
      await ensurePlanetScaleDatabase(planetscale, {
        organization,
        name: databaseName,
        region,
        clusterSize: 'PS-5',
        kind: 'postgresql',
        replicas: 0,
      });

      await updateConfigField('planetscale', 'database', databaseName);
      await markComplete('planetscale', 'createDB');
      await onStepComplete?.();
    }

    if (!(await isComplete('planetscale', 'renameProductionBranch'))) {
      await onStepComplete?.('Waiting for cluster to initialize...');
      // why: infra's branch wait throws on a 404, and a new database's main branch can 404 briefly.
      await retryWithTimeout(
        () =>
          renamePlanetScaleBranch(planetscale, {
            organization,
            database: databaseName,
            branch: 'main',
            newName: 'prod',
          }),
        {
          maxRetries: 20,
          delayMs: 3000,
          retryCondition: (error) =>
            error instanceof ApiError && error.code === 'provider_not_found',
          timeoutMessage: 'PlanetScale main branch did not appear within a minute',
        },
      );
      await markComplete('planetscale', 'renameProductionBranch');
      await onStepComplete?.();
    }

    if (!(await isComplete('planetscale', 'createStagingBranch'))) {
      await onStepComplete?.('Waiting for cluster to initialize...');
      await ensurePlanetScaleBranch(planetscale, {
        organization,
        database: databaseName,
        name: 'staging',
        parentBranch: 'prod',
      });
      await markComplete('planetscale', 'createStagingBranch');
      await onStepComplete?.();
    }

    // why: a role's password is shown once, so creating it and storing its URL are one step.
    const createRoleConnectionUrlOrThrow = async (branch: string, roleName: string) => {
      const role = await createPlanetScaleRoleWhenBranchReady(planetscale, {
        organization,
        database: databaseName,
        branch,
        name: roleName,
      });
      const connectionUrl = planetscaleRoleConnectionUrl(role);
      if (!connectionUrl)
        throw new Error(`PlanetScale role ${roleName} came back without a password.`);
      return connectionUrl;
    };

    if (!(await isComplete('planetscale', 'storeProdConnectionString'))) {
      await onStepComplete?.('Creating production role...');
      const prodConnectionString = await createRoleConnectionUrlOrThrow(
        'prod',
        `${configProjectName}-production-init`,
      );

      await onStepComplete?.('Storing prod connection string in Infisical...');
      await setSecretAsync(
        infisicalProjectId,
        'prod',
        'DATABASE_URL',
        prodConnectionString,
        '/api',
      );
      await markComplete('planetscale', 'createProdRole');
      await markComplete('planetscale', 'storeProdConnectionString');
      await onStepComplete?.();
    }

    if (!(await isComplete('planetscale', 'storeStagingConnectionString'))) {
      await onStepComplete?.('Creating staging role...');
      const stagingConnectionString = await createRoleConnectionUrlOrThrow(
        'staging',
        `${configProjectName}-staging-init`,
      );

      await onStepComplete?.('Storing staging connection string in Infisical...');
      await setSecretAsync(
        infisicalProjectId,
        'staging',
        'DATABASE_URL',
        stagingConnectionString,
        '/api',
      );
      await markComplete('planetscale', 'createStagingRole');
      await markComplete('planetscale', 'storeStagingConnectionString');
      await onStepComplete?.();
    }

    // Step 9: Initialize Prisma migration table (run on both prod and staging)
    if (!(await isComplete('planetscale', 'initProdMigrationTable'))) {
      try {
        // Fetch connection strings from Infisical (source of truth)
        await onStepComplete?.('Fetching prod connection string from Infisical...');
        const prodConnectionString = await fetchSecretOrThrow('DATABASE_URL', {
          projectId: infisicalProjectId,
          environment: 'prod',
          path: '/api',
        });

        // Initialize _prisma_migrations table in production branch
        await onStepComplete?.('Initializing migration table (production)...');
        await initPrismaMigrationTable(prodConnectionString);
        await markComplete('planetscale', 'initProdMigrationTable');
        await onStepComplete?.();
      } catch (error) {
        throw new Error(`Failed to initialize prod migration table: ${errorMessage(error)}`);
      }
    }

    if (!(await isComplete('planetscale', 'initStagingMigrationTable'))) {
      try {
        await onStepComplete?.('Fetching staging connection string from Infisical...');
        const stagingConnectionString = await fetchSecretOrThrow('DATABASE_URL', {
          projectId: infisicalProjectId,
          environment: 'staging',
          path: '/api',
        });

        // Initialize _prisma_migrations table in staging branch
        await onStepComplete?.('Initializing migration table (staging)...');
        await initPrismaMigrationTable(stagingConnectionString);
        await markComplete('planetscale', 'initStagingMigrationTable');
        await onStepComplete?.();
      } catch (error) {
        throw new Error(`Failed to initialize staging migration table: ${errorMessage(error)}`);
      }
    }

    // Step 10: Configure database settings (PostgreSQL handles FK constraints natively)
    if (!(await isComplete('planetscale', 'configureDB'))) {
      await markComplete('planetscale', 'configureDB');
      await onStepComplete?.();
    }

    // Suppressed for TUI: console.log('\n✅ PlanetScale setup complete!');
    // Suppressed for TUI: console.log(`\n📝 Next steps:`);
    // Suppressed for TUI: console.log(`   • Store connection strings in Infisical`);
    // Suppressed for TUI: console.log(`   • Run database migrations`);
    // Suppressed for TUI: console.log(`   • Configure Render/Vercel to use these connections\n`);

    // Fetch connection strings from Infisical (source of truth)
    const prodConnectionString = await fetchSecretOrThrow('DATABASE_URL', {
      projectId: infisicalProjectId,
      environment: 'prod',
      path: '/api',
    });

    const stagingConnectionString = await fetchSecretOrThrow('DATABASE_URL', {
      projectId: infisicalProjectId,
      environment: 'staging',
      path: '/api',
    });

    return {
      databaseName,
      productionBranch: {
        name: 'prod',
        connectionString: prodConnectionString,
      },
      stagingBranch: {
        name: 'staging',
        connectionString: stagingConnectionString,
      },
    };
  } catch (error) {
    const errorMsg = errorMessage(error);
    await setError('planetscale', errorMsg);
    throw error;
  }
};
