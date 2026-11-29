import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { infisicalRecorder } from '../../api/infisicalRecorder';
import { createMockConfig, defaultConfig } from '../../tests/mocks';
import type { ProjectConfig } from '../../utils/fetchProjectConfig';

const config = createMockConfig();

const cloneDefaultConfig = (): ProjectConfig => structuredClone(defaultConfig);
const liveProjectId = process.env.INFISICAL_PROJECT_ID ?? 'workspace-123';
const liveOrganizationId = process.env.INFISICAL_ORG_ID ?? 'org-123';

config.install();

describe('Infisical Resume Scenario', () => {
  beforeEach(() => {
    infisicalRecorder.clearQueues();
    config.clearAll();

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
        projectId: liveProjectId,
        organizationId: liveOrganizationId,
        organizationSlug: 'template-org',
        projectSlug: 'template',
        configProjectName: cloneDefaultConfig().project.name,
      },
    });

    config.markComplete('infisical', [
      'selectOrg',
      'createProject',
      'createRootApiFolder',
      'createRootWebFolder',
      'createRootAdminFolder',
      'createRootSuperadminFolder',
      'createStagingApiFolder',
      'createStagingWebFolder',
      'createStagingAdminFolder',
      'createStagingSuperadminFolder',
      'createProdApiFolder',
      'createProdWebFolder',
      'createProdAdminFolder',
      'createProdSuperadminFolder',
      'createStagingApiRootImport',
      'createStagingApiRootAppImport',
      'createStagingApiEnvImport',
      'createStagingWebRootImport',
      'createStagingWebRootAppImport',
      'createStagingWebEnvImport',
      'createStagingAdminRootImport',
      'createStagingAdminRootAppImport',
      'createStagingSuperadminRootImport',
      'createStagingSuperadminRootAppImport',
      'createStagingSuperadminEnvImport',
      'createProdApiRootImport',
      'createProdApiRootAppImport',
      'createProdApiEnvImport',
      'createProdWebRootImport',
      'createProdWebRootAppImport',
      'createProdWebEnvImport',
      'createProdAdminRootImport',
      'createProdAdminRootAppImport',
      'createProdAdminEnvImport',
      'createProdSuperadminRootImport',
      'createProdSuperadminRootAppImport',
      'createProdSuperadminEnvImport',
      'storeProjectNameSecret',
      'storeViteProjectNameSecret',
      'storeViteAppShortNameSecret',
      'storeWebAppNameSecret',
      'storeAdminAppNameSecret',
      'storeSuperadminAppNameSecret',
      'ensureProdApiAuthSecret',
      'ensureStagingApiAuthSecret',
      'ensureProdWebhookSigningKeys',
      'ensureStagingWebhookSigningKeys',
    ]);

    // renameEnv: the project already has root, so nothing is renamed
    infisicalRecorder.queue('http', 'projects.read.renamedRootEnv');
    // createStagingAdminEnvImport: no import yet, so one is created
    infisicalRecorder.queueMany('http', [
      'secretImports.list.none',
      'secretImports.create.stagingAdmin',
    ]);
    // the always-run NODE_ENV and ENVIRONMENT×2 writes
    infisicalRecorder.queueMany('http', ['secrets.set.ok', 'secrets.set.ok', 'secrets.set.ok']);
    // webhook keys are re-read every run; a masked value is not a key, so each env's pair is rewritten
    for (let i = 0; i < 2; i++) {
      infisicalRecorder.queueMany('http', [
        'secrets.read.masked',
        'secrets.read.masked',
        'secrets.set.ok',
        'secrets.set.ok',
      ]);
    }
    // encryption keys always re-read: 3 ENCRYPTED_MODELS prefixes × 2 envs × (VERSION, KEY_CURRENT)
    for (let i = 0; i < 12; i++) infisicalRecorder.queue('http', 'secrets.read.masked');
  });

  afterEach(() => {
    infisicalRecorder.clearQueues();
    config.clearAll();
  });

  test('resumes only the missing rename/import steps and skips completed auth secrets', async () => {
    const { setupInfisical } = await import(`../infisicalSetup?real=${Date.now()}`);

    await setupInfisical('org-123');

    // no folder call: VCR throws on a request with no cassette queued

    expect(config.mocks.markComplete).toHaveBeenCalledWith('infisical', 'renameEnv');
    expect(config.mocks.markComplete).toHaveBeenCalledWith(
      'infisical',
      'createStagingAdminEnvImport',
    );
    expect(config.mocks.markComplete).not.toHaveBeenCalledWith(
      'infisical',
      'ensureProdApiAuthSecret',
    );
    expect(config.mocks.markComplete).not.toHaveBeenCalledWith(
      'infisical',
      'ensureStagingApiAuthSecret',
    );
    // Encryption-keys step re-runs and re-marks complete (idempotent) — existing keys detected, no writes.
    expect(config.mocks.markComplete).toHaveBeenCalledWith('infisical', 'ensureProdEncryptionKeys');
    expect(config.mocks.markComplete).toHaveBeenCalledWith(
      'infisical',
      'ensureStagingEncryptionKeys',
    );

    // All VCR cassettes consumed — no extra setSecret/fetchSecret calls happened
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});
