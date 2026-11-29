import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { githubApi } from '../../api/github';
import { infisicalRecorder } from '../../api/infisicalRecorder';
import { vercelRecorder } from '../../api/vercelRecorder';
import { createMockConfig, defaultConfig } from '../../tests/mocks';
import type { ProjectConfig } from '../../utils/fetchProjectConfig';

const config = createMockConfig();

const cloneDefaultConfig = (): ProjectConfig => structuredClone(defaultConfig);
const liveTeamId = process.env.VERCEL_TEAM_ID ?? 'team_123';
const _liveTeamSlug =
  process.env.VERCEL_TEAM_NAME?.toLowerCase().replace(/\s+/g, '-') ?? 'template-team';

config.install();

describe('Vercel Bootstrap Resume Scenario', () => {
  beforeEach(() => {
    infisicalRecorder.clearQueues();
    vercelRecorder.clearQueues();
    githubApi.vcr.clearQueues();
    config.clearAll();

    config.setConfig({
      ...cloneDefaultConfig(),
      project: {
        ...cloneDefaultConfig().project,
        name: process.env.PROJECT_NAME ?? cloneDefaultConfig().project.name,
        organization: process.env.ORGANIZATION_NAME ?? 'inixiative',
      },
      infisical: {
        ...cloneDefaultConfig().infisical,
        projectId: process.env.INFISICAL_PROJECT_ID ?? 'infisical-proj-id-000',
      },
      vercel: {
        ...cloneDefaultConfig().vercel,
        teamId: liveTeamId,
        teamName: process.env.VERCEL_TEAM_NAME ?? 'Template Team',
        connectionId: '',
        webProjectId: 'web_proj_123',
        adminProjectId: 'admin_proj_123',
        superadminProjectId: 'superadmin_proj_123',
        configProjectName: process.env.PROJECT_NAME ?? cloneDefaultConfig().project.name,
      },
    });

    // All steps complete except createInfisicalConnection
    config.markComplete(
      'vercel',
      Object.keys(defaultConfig.vercel.progress).filter(
        (action) => action !== 'createInfisicalConnection',
      ),
    );

    // the team list runs on every setup
    vercelRecorder.queue('http', 'teams.list.default');
    // createInfisicalConnection: none exists yet, so one is created
    infisicalRecorder.queueMany('http', [
      'vercelConnections.list.none',
      'vercelConnections.create.default',
    ]);
  });

  afterEach(() => {
    infisicalRecorder.clearQueues();
    vercelRecorder.clearQueues();
    githubApi.vcr.clearQueues();
    config.clearAll();
  });

  test('resumes only the missing Infisical Vercel connection step', async () => {
    const syncConfigMock = async () => {};
    const { setupVercel } = await import(`../vercelSetup?real=${Date.now()}`);

    await setupVercel(liveTeamId, 'Template Team', syncConfigMock);

    // the created connection's id was recorded
    expect(config.mocks.updateConfigField).toHaveBeenCalledWith(
      'vercel',
      'connectionId',
      expect.any(String),
    );
    expect(config.mocks.markComplete).toHaveBeenCalledWith('vercel', 'createInfisicalConnection');

    // No other API calls happened — VCR would throw if they did (no cassettes queued)
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
    expect(vercelRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});
