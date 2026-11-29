import { ApiError } from '@inixiative/api-client';
import {
  ensureInfisicalVercelConnection,
  ensureInfisicalVercelSync,
  ensureVercelProject,
  type VercelEnvironmentTarget,
  vercelOperations,
} from '@inixiative/infra';
import { githubApi } from '../api/github';
import { infisicalClient } from '../api/infisicalClient';
import { setSecretAsync } from '../api/setSecretAsync';
import { vercelClient } from '../api/vercelClient';
import { vercelCliToken } from '../api/vercelCliToken';
import { updateConfigField, updateConfigFields } from '../utils/configHelpers';
import { errorMessage } from '../utils/errorMessage';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';
import { isComplete, markComplete, setError } from '../utils/progressTracking';

const buildVercelProductionUrl = (projectName: string, teamSlug: string): string => {
  return `https://${projectName}-${teamSlug}.vercel.app`;
};

const buildVercelBranchUrl = (
  projectName: string,
  branchName: string,
  teamSlug: string,
): string => {
  return `https://${projectName}-git-${branchName}-${teamSlug}.vercel.app`;
};

type VercelAppSyncInput = {
  infisicalProjectId: string;
  connectionId: string;
  syncName: string;
  infisicalEnvironment: string;
  infisicalSecretPath: string;
  vercelProjectId: string;
  vercelProjectName: string;
  vercelEnvironment: VercelEnvironmentTarget;
  vercelTeamId: string;
};

const ensureVercelAppSync = (input: VercelAppSyncInput) =>
  ensureInfisicalVercelSync(infisicalClient, {
    projectId: input.infisicalProjectId,
    connectionId: input.connectionId,
    name: input.syncName,
    description: `Sync ${input.infisicalEnvironment} secrets to Vercel ${input.vercelEnvironment} for ${input.vercelProjectName}`,
    environment: input.infisicalEnvironment,
    secretPath: input.infisicalSecretPath,
    destinationConfig: {
      app: input.vercelProjectId,
      appName: input.vercelProjectName,
      env: input.vercelEnvironment,
      teamId: input.vercelTeamId,
    },
  });

const configureVercelRootDirectory = (projectId: string, teamId: string, rootDirectory: string) =>
  vercelOperations['projects.update'](vercelClient, { idOrName: projectId, teamId, rootDirectory });

const createVercelStagingEnvironment = async (projectId: string, teamId: string) => {
  try {
    await vercelOperations['customEnvironments.create'](vercelClient, {
      idOrName: projectId,
      teamId,
      slug: 'staging',
      description: 'Staging environment',
      branchMatcher: { type: 'equals', pattern: 'main' },
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'vercel_custom_environment_limit') return;
    throw error;
  }
};

const linkVercelProjectToGitHub = (projectId: string, teamId: string, repo: string) =>
  vercelOperations['projects.link'](vercelClient, {
    idOrName: projectId,
    teamId,
    type: 'github',
    repo,
  });

/**
 * Setup Vercel projects for web, admin, and superadmin apps
 */
export const setupVercel = async (
  teamId: string,
  teamName: string,
  syncConfig: () => Promise<void>,
): Promise<void> => {
  try {
    const projectConfig = await fetchProjectConfig();
    const projectName = projectConfig.project.name;
    const infisicalProjectId = projectConfig.infisical.projectId;
    let webProjectId = projectConfig.vercel.webProjectId;
    let adminProjectId = projectConfig.vercel.adminProjectId;
    let superadminProjectId = projectConfig.vercel.superadminProjectId;
    let connectionId = projectConfig.vercel.connectionId;

    // Per-app feature gates: skip the entire web/admin/superadmin block when
    // that app is disabled. Combined with the staging gate, a Tribe-style
    // setup (only superadmin, no staging) provisions just one project.
    const webEnabled = projectConfig.features.apps.web.enabled;
    const adminEnabled = projectConfig.features.apps.admin.enabled;
    const superadminEnabled = projectConfig.features.apps.superadmin.enabled;
    // Skip every staging-env / staging-sync / preview-sync / staging-URL
    // substep when staging is disabled — paired with per-app gates above.
    const stagingEnabled = projectConfig.features.staging.enabled;
    // Skip GitHub auto-deploy linking when gitConnectFrontend is off (e.g.
    // Vercel Hobby + private org repo, manual `vercel --prod` workflow).
    const gitConnect = projectConfig.features.gitConnectFrontend.enabled;
    let vercelToken = '';
    const teamSlug = (await vercelOperations['teams.list'](vercelClient, {})).find(
      (team) => team.id === teamId,
    )?.slug;

    if (!teamSlug) {
      throw new Error(
        'Could not resolve the selected Vercel team slug. Re-select the team and retry.',
      );
    }

    // Step 1: Store team selection in config
    if (!(await isComplete('vercel', 'selectTeam'))) {
      await updateConfigFields('vercel', { teamId, teamName, configProjectName: projectName });

      await markComplete('vercel', 'selectTeam');
      await syncConfig();
    } else if (
      !projectConfig.vercel.teamId ||
      !projectConfig.vercel.teamName ||
      !projectConfig.vercel.configProjectName
    ) {
      // Defensive: re-populate config values if they were lost
      await updateConfigFields('vercel', { teamId, teamName, configProjectName: projectName });
      await syncConfig();
    }

    // Step 2: Store team ID in Infisical
    if (!(await isComplete('vercel', 'storeTeamIdSecret'))) {
      await setSecretAsync(infisicalProjectId, 'root', 'VERCEL_TEAM_ID', teamId);
      await markComplete('vercel', 'storeTeamIdSecret');
      await syncConfig();
    }

    // Step 3: Store team name in Infisical
    if (!(await isComplete('vercel', 'storeTeamNameSecret'))) {
      await setSecretAsync(infisicalProjectId, 'root', 'VERCEL_TEAM_NAME', teamName);
      await markComplete('vercel', 'storeTeamNameSecret');
      await syncConfig();
    }

    // Step 4: Check GitHub integration (once, before creating projects)
    if (!(await isComplete('vercel', 'promptedForGithub'))) {
      // Check if Vercel GitHub App is installed using GitHub API
      const isVercelAppInstalled = await githubApi.isAppInstalled(
        projectConfig.project.organization,
        'vercel',
      );

      if (!isVercelAppInstalled) {
        // GitHub App not installed - throw to trigger prompt
        throw new Error('GITHUB_NOT_CONNECTED');
      }

      await markComplete('vercel', 'promptedForGithub');
      await syncConfig();
    }

    // Step 5: Store Vercel API token in Infisical
    if (!(await isComplete('vercel', 'storeVercelToken'))) {
      vercelToken = await vercelCliToken();
      await setSecretAsync(infisicalProjectId, 'root', 'VERCEL_API_TOKEN', vercelToken);
      await markComplete('vercel', 'storeVercelToken');
      await syncConfig();
    }

    // Step 6: Ensure Vercel connection exists in Infisical
    if (!connectionId || !(await isComplete('vercel', 'createInfisicalConnection'))) {
      if (!vercelToken) {
        vercelToken = await vercelCliToken();
      }

      if (!connectionId) {
        const connection = await ensureInfisicalVercelConnection(infisicalClient, {
          projectId: infisicalProjectId,
          name: `${projectName}-vercel-connection`,
          apiToken: vercelToken,
        });
        connectionId = connection.id;
        await updateConfigField('vercel', 'connectionId', connectionId);
      }

      await markComplete('vercel', 'createInfisicalConnection');
      await syncConfig();
    }

    // === WEB APP ===

    // Step 7: Create web project (idempotent — finds existing by name on retry)
    if (webEnabled && !(await isComplete('vercel', 'createWebProject'))) {
      const webProjectName = `${projectName}-web`;
      const webProject = await ensureVercelProject(vercelClient, {
        name: webProjectName,
        teamId,
      });

      webProjectId = webProject.id;
      await updateConfigField('vercel', 'webProjectId', webProjectId);
      await markComplete('vercel', 'createWebProject');
      await syncConfig();
    }

    // Step 8: Configure Web root directory
    if (webEnabled && !(await isComplete('vercel', 'configureWebRootDirectory'))) {
      await configureVercelRootDirectory(webProjectId, teamId, 'apps/web');

      await markComplete('vercel', 'configureWebRootDirectory');
      await syncConfig();
    }

    // Step 9: Create Web staging environment (optional - requires Pro/Enterprise)
    if (
      webEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createWebStagingEnvironment'))
    ) {
      await createVercelStagingEnvironment(webProjectId, teamId);

      await markComplete('vercel', 'createWebStagingEnvironment');
      await syncConfig();
    }

    // Step 10: Link Web project to GitHub
    if (webEnabled && gitConnect && !(await isComplete('vercel', 'linkWebGitHub'))) {
      await linkVercelProjectToGitHub(
        webProjectId,
        teamId,
        `${projectConfig.project.organization}/${projectConfig.project.name}`,
      );

      await markComplete('vercel', 'linkWebGitHub');
      await syncConfig();
    }

    // Step 11: Configure Web branches
    // Branch deploy config lives in apps/web/vercel.json (git.deploymentEnabled).
    // Currently only main deploys; feature branches are skipped to avoid build costs.
    // TODO: When launched, enable preview deploys for PR branches by updating vercel.json
    // or adding a prod branch. See: https://vercel.com/docs/projects/overview#git
    if (webEnabled && gitConnect && !(await isComplete('vercel', 'configureWebBranches'))) {
      await markComplete('vercel', 'configureWebBranches');
      await syncConfig();
    }

    // Step 12: Create Infisical sync for Web → production
    if (webEnabled && !(await isComplete('vercel', 'createWebInfisicalSyncProd'))) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-prod-web`,
        infisicalEnvironment: 'prod',
        infisicalSecretPath: '/web',
        vercelProjectId: webProjectId,
        vercelProjectName: `${projectName}-web`,
        vercelEnvironment: 'production',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createWebInfisicalSyncProd');
      await syncConfig();
    }

    // Step 13: Create Infisical sync for Web → staging (custom environment via preview + branch)
    if (
      webEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createWebInfisicalSyncStaging'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-staging-web`,
        infisicalEnvironment: 'staging',
        infisicalSecretPath: '/web',
        vercelProjectId: webProjectId,
        vercelProjectName: `${projectName}-web`,
        vercelEnvironment: 'preview',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createWebInfisicalSyncStaging');
      await syncConfig();
    }

    // Step 14: Create Infisical sync for Web → preview (optional)
    if (
      webEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createWebInfisicalSyncPreview'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-preview-web`,
        infisicalEnvironment: 'staging', // Use staging secrets for preview
        infisicalSecretPath: '/web',
        vercelProjectId: webProjectId,
        vercelProjectName: `${projectName}-web`,
        vercelEnvironment: 'preview', // Vercel preview environment
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createWebInfisicalSyncPreview');
      await syncConfig();
    }

    if (webEnabled && !(await isComplete('vercel', 'storeProdWebUrls'))) {
      const prodWebUrl = buildVercelProductionUrl(`${projectName}-web`, teamSlug);
      await setSecretAsync(infisicalProjectId, 'prod', 'WEB_URL', prodWebUrl, '/');
      await setSecretAsync(infisicalProjectId, 'prod', 'VITE_WEB_URL', prodWebUrl, '/');
      await markComplete('vercel', 'storeProdWebUrls');
      await syncConfig();
    }

    if (webEnabled && stagingEnabled && !(await isComplete('vercel', 'storeStagingWebUrls'))) {
      const stagingWebUrl = buildVercelBranchUrl(`${projectName}-web`, 'main', teamSlug);
      await setSecretAsync(infisicalProjectId, 'staging', 'WEB_URL', stagingWebUrl, '/');
      await setSecretAsync(infisicalProjectId, 'staging', 'VITE_WEB_URL', stagingWebUrl, '/');
      await markComplete('vercel', 'storeStagingWebUrls');
      await syncConfig();
    }

    // === ADMIN APP ===

    // Step 15: Create admin project (idempotent — finds existing by name on retry)
    if (adminEnabled && !(await isComplete('vercel', 'createAdminProject'))) {
      const adminProjectName = `${projectName}-admin`;
      const adminProject = await ensureVercelProject(vercelClient, {
        name: adminProjectName,
        teamId,
      });

      adminProjectId = adminProject.id;
      await updateConfigField('vercel', 'adminProjectId', adminProjectId);
      await markComplete('vercel', 'createAdminProject');
      await syncConfig();
    }

    // Step 16: Configure Admin root directory
    if (adminEnabled && !(await isComplete('vercel', 'configureAdminRootDirectory'))) {
      await configureVercelRootDirectory(adminProjectId, teamId, 'apps/admin');

      await markComplete('vercel', 'configureAdminRootDirectory');
      await syncConfig();
    }

    // Step 17: Create Admin staging environment (optional - requires Pro/Enterprise)
    if (
      adminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createAdminStagingEnvironment'))
    ) {
      await createVercelStagingEnvironment(adminProjectId, teamId);

      await markComplete('vercel', 'createAdminStagingEnvironment');
      await syncConfig();
    }

    // Step 18: Link Admin project to GitHub
    if (adminEnabled && gitConnect && !(await isComplete('vercel', 'linkAdminGitHub'))) {
      await linkVercelProjectToGitHub(
        adminProjectId,
        teamId,
        `${projectConfig.project.organization}/${projectConfig.project.name}`,
      );

      await markComplete('vercel', 'linkAdminGitHub');
      await syncConfig();
    }

    /// Step 19: Configure Admin branches
    // Branch deploy config lives in apps/admin/vercel.json (git.deploymentEnabled).
    // Currently only main deploys; feature branches skipped to avoid build costs.
    // TODO: Enable preview deploys for PR branches when launched.
    if (adminEnabled && gitConnect && !(await isComplete('vercel', 'configureAdminBranches'))) {
      await markComplete('vercel', 'configureAdminBranches');
      await syncConfig();
    }

    // Step 20: Create Infisical sync for Admin → production
    if (adminEnabled && !(await isComplete('vercel', 'createAdminInfisicalSyncProd'))) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-prod-admin`,
        infisicalEnvironment: 'prod',
        infisicalSecretPath: '/admin',
        vercelProjectId: adminProjectId,
        vercelProjectName: `${projectName}-admin`,
        vercelEnvironment: 'production',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createAdminInfisicalSyncProd');
      await syncConfig();
    }

    // Step 21: Create Infisical sync for Admin → staging (custom environment via preview + branch)
    if (
      adminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createAdminInfisicalSyncStaging'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-staging-admin`,
        infisicalEnvironment: 'staging',
        infisicalSecretPath: '/admin',
        vercelProjectId: adminProjectId,
        vercelProjectName: `${projectName}-admin`,
        vercelEnvironment: 'preview',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createAdminInfisicalSyncStaging');
      await syncConfig();
    }

    // Step 22: Create Infisical sync for Admin → preview
    if (
      adminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createAdminInfisicalSyncPreview'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-preview-admin`,
        infisicalEnvironment: 'staging', // Use staging secrets for preview
        infisicalSecretPath: '/admin',
        vercelProjectId: adminProjectId,
        vercelProjectName: `${projectName}-admin`,
        vercelEnvironment: 'preview', // Vercel preview environment
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createAdminInfisicalSyncPreview');
      await syncConfig();
    }

    if (adminEnabled && !(await isComplete('vercel', 'storeProdAdminUrls'))) {
      const prodAdminUrl = buildVercelProductionUrl(`${projectName}-admin`, teamSlug);
      await setSecretAsync(infisicalProjectId, 'prod', 'ADMIN_URL', prodAdminUrl, '/');
      await setSecretAsync(infisicalProjectId, 'prod', 'VITE_ADMIN_URL', prodAdminUrl, '/');
      await markComplete('vercel', 'storeProdAdminUrls');
      await syncConfig();
    }

    if (adminEnabled && stagingEnabled && !(await isComplete('vercel', 'storeStagingAdminUrls'))) {
      const stagingAdminUrl = buildVercelBranchUrl(`${projectName}-admin`, 'main', teamSlug);
      await setSecretAsync(infisicalProjectId, 'staging', 'ADMIN_URL', stagingAdminUrl, '/');
      await setSecretAsync(infisicalProjectId, 'staging', 'VITE_ADMIN_URL', stagingAdminUrl, '/');
      await markComplete('vercel', 'storeStagingAdminUrls');
      await syncConfig();
    }

    // === SUPERADMIN APP ===

    // Step 23: Create superadmin project (idempotent — finds existing by name on retry)
    if (superadminEnabled && !(await isComplete('vercel', 'createSuperadminProject'))) {
      const superadminProjectName = `${projectName}-superadmin`;
      const superadminProject = await ensureVercelProject(vercelClient, {
        name: superadminProjectName,
        teamId,
      });

      superadminProjectId = superadminProject.id;
      await updateConfigField('vercel', 'superadminProjectId', superadminProjectId);
      await markComplete('vercel', 'createSuperadminProject');
      await syncConfig();
    }

    // Step 24: Configure Superadmin root directory
    if (superadminEnabled && !(await isComplete('vercel', 'configureSuperadminRootDirectory'))) {
      await configureVercelRootDirectory(superadminProjectId, teamId, 'apps/superadmin');

      await markComplete('vercel', 'configureSuperadminRootDirectory');
      await syncConfig();
    }

    // Step 25: Create Superadmin staging environment (optional - requires Pro/Enterprise)
    if (
      superadminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createSuperadminStagingEnvironment'))
    ) {
      await createVercelStagingEnvironment(superadminProjectId, teamId);

      await markComplete('vercel', 'createSuperadminStagingEnvironment');
      await syncConfig();
    }

    // Step 26: Link Superadmin project to GitHub
    if (superadminEnabled && gitConnect && !(await isComplete('vercel', 'linkSuperadminGitHub'))) {
      await linkVercelProjectToGitHub(
        superadminProjectId,
        teamId,
        `${projectConfig.project.organization}/${projectConfig.project.name}`,
      );

      await markComplete('vercel', 'linkSuperadminGitHub');
      await syncConfig();
    }

    /// Step 27: Configure Superadmin branches
    // Branch deploy config lives in apps/superadmin/vercel.json (git.deploymentEnabled).
    // Currently only main deploys; feature branches skipped to avoid build costs.
    // TODO: Enable preview deploys for PR branches when launched.
    if (
      superadminEnabled &&
      gitConnect &&
      !(await isComplete('vercel', 'configureSuperadminBranches'))
    ) {
      await markComplete('vercel', 'configureSuperadminBranches');
      await syncConfig();
    }

    // Step 28: Create Infisical sync for Superadmin → production
    if (superadminEnabled && !(await isComplete('vercel', 'createSuperadminInfisicalSyncProd'))) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-prod-superadmin`,
        infisicalEnvironment: 'prod',
        infisicalSecretPath: '/superadmin',
        vercelProjectId: superadminProjectId,
        vercelProjectName: `${projectName}-superadmin`,
        vercelEnvironment: 'production',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createSuperadminInfisicalSyncProd');
      await syncConfig();
    }

    // Step 29: Create Infisical sync for Superadmin → staging (custom environment via preview + branch)
    if (
      superadminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createSuperadminInfisicalSyncStaging'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-staging-superadmin`,
        infisicalEnvironment: 'staging',
        infisicalSecretPath: '/superadmin',
        vercelProjectId: superadminProjectId,
        vercelProjectName: `${projectName}-superadmin`,
        vercelEnvironment: 'preview',
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createSuperadminInfisicalSyncStaging');
      await syncConfig();
    }

    // Step 30: Create Infisical sync for Superadmin → preview
    if (
      superadminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'createSuperadminInfisicalSyncPreview'))
    ) {
      await ensureVercelAppSync({
        infisicalProjectId,
        connectionId,
        syncName: `${projectName}-preview-superadmin`,
        infisicalEnvironment: 'staging', // Use staging secrets for preview
        infisicalSecretPath: '/superadmin',
        vercelProjectId: superadminProjectId,
        vercelProjectName: `${projectName}-superadmin`,
        vercelEnvironment: 'preview', // Vercel preview environment
        vercelTeamId: teamId,
      });

      await markComplete('vercel', 'createSuperadminInfisicalSyncPreview');
      await syncConfig();
    }

    if (superadminEnabled && !(await isComplete('vercel', 'storeProdSuperadminUrls'))) {
      const prodSuperadminUrl = buildVercelProductionUrl(`${projectName}-superadmin`, teamSlug);
      await setSecretAsync(infisicalProjectId, 'prod', 'SUPERADMIN_URL', prodSuperadminUrl, '/');
      await setSecretAsync(
        infisicalProjectId,
        'prod',
        'VITE_SUPERADMIN_URL',
        prodSuperadminUrl,
        '/',
      );
      await markComplete('vercel', 'storeProdSuperadminUrls');
      await syncConfig();
    }

    if (
      superadminEnabled &&
      stagingEnabled &&
      !(await isComplete('vercel', 'storeStagingSuperadminUrls'))
    ) {
      const stagingSuperadminUrl = buildVercelBranchUrl(
        `${projectName}-superadmin`,
        'main',
        teamSlug,
      );
      await setSecretAsync(
        infisicalProjectId,
        'staging',
        'SUPERADMIN_URL',
        stagingSuperadminUrl,
        '/',
      );
      await setSecretAsync(
        infisicalProjectId,
        'staging',
        'VITE_SUPERADMIN_URL',
        stagingSuperadminUrl,
        '/',
      );
      await markComplete('vercel', 'storeStagingSuperadminUrls');
      await syncConfig();
    }

    // Step 31: Mark setup complete
    if (!(await isComplete('vercel', 'deployProduction'))) {
      // All done! Projects created, GitHub linked, Infisical synced
      await markComplete('vercel', 'deployProduction');
      await syncConfig();
    }
  } catch (error) {
    await setError('vercel', errorMessage(error));
    await syncConfig();
    throw error;
  }
};
