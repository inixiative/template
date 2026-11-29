/**
 * Test: PlanetScale setup resume scenario
 *
 * Verifies that when resuming with passwords already created:
 * 1. Doesn't try to create new roles (would cause "Display name already taken")
 * 2. Fetches connection strings from Infisical
 * 3. Successfully runs initMigrationTable step
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { infisicalRecorder } from '../../api/infisicalRecorder';
import { planetscaleRecorder } from '../../api/planetscaleRecorder';
import { createMockConfig, createMockSystem } from '../../tests/mocks';

// Create service mocks
const config = createMockConfig();
const system = createMockSystem();

// Install all mocks (must be before importing setup code)
config.install();
system.install();

describe('PlanetScale Resume Scenario', () => {
  beforeEach(() => {
    planetscaleRecorder.clearQueues();
    infisicalRecorder.clearQueues();
    config.clearAll();
    system.clearAll();
    system.stubExec('bun --cwd packages/db scripts/initMigrationTable.ts', {
      stdout: '',
      stderr: '',
    });

    // Resume scenario: provider-side setup is complete up to per-environment connection strings
    config.markComplete('planetscale', [
      'selectOrg',
      'selectRegion',
      'recordTokenId',
      'storeOrganizationSecret',
      'storeRegionSecret',
      'storeTokenIdSecret',
      'storeTokenSecret',
      'createDB',
      'renameProductionBranch',
      'createStagingBranch',
      'createProdRole',
      'createStagingRole',
      'storeProdConnectionString',
      'storeStagingConnectionString',
    ]);

    infisicalRecorder.queueMany('http', [
      // the service token id the PlanetScale client is made with
      'secrets.read.masked',
      // the initProdMigrationTable and initStagingMigrationTable steps
      'secrets.read.prodDatabaseUrl',
      'secrets.read.stagingDatabaseUrl',
      // the final return reads both again
      'secrets.read.prodDatabaseUrl',
      'secrets.read.stagingDatabaseUrl',
    ]);
  });

  afterEach(() => {
    planetscaleRecorder.clearQueues();
    infisicalRecorder.clearQueues();
    config.clearAll();
    system.clearAll();
  });

  test('should NOT create new roles when resuming', async () => {
    const { setupPlanetScale } = await import('../planetscaleSetup');
    await setupPlanetScale('test-org');
  }, 60_000);

  test('should fetch connection strings from Infisical and init migration tables', async () => {
    const { setupPlanetScale } = await import('../planetscaleSetup');
    await setupPlanetScale('test-org');

    // every cassette consumed, and no PlanetScale call made on resume
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
    expect(planetscaleRecorder.isQueueEmpty()).toBe(true);

    const calls = system.mocks.exec.mock.calls;
    const migrationCalls = calls.filter(
      (call) => typeof call[0] === 'string' && call[0].includes('initMigrationTable'),
    );
    expect(migrationCalls).toHaveLength(2);
  }, 60_000);

  test('should mark both migration table steps as complete', async () => {
    const { setupPlanetScale } = await import('../planetscaleSetup');
    await setupPlanetScale('test-org');

    expect(config.mocks.markComplete).toHaveBeenCalledWith('planetscale', 'initProdMigrationTable');
    expect(config.mocks.markComplete).toHaveBeenCalledWith(
      'planetscale',
      'initStagingMigrationTable',
    );
  }, 60_000);

  test('should configure database after migration table init', async () => {
    const { setupPlanetScale } = await import('../planetscaleSetup');
    await setupPlanetScale('test-org');

    expect(config.mocks.markComplete).toHaveBeenCalledWith('planetscale', 'configureDB');
  }, 60_000);
});
