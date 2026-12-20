import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { clearHookRegistry, db } from '@template/db';
import { cleanupTouchedTables, createIntegration, createUser } from '@template/db/test';
import { registerHooks } from '#/hooks';

beforeEach(() => {
  clearHookRegistry();
  registerHooks();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('integrationConfigurationUrl hook', () => {
  it('stores configuration.url as its parsed base URL on create', async () => {
    const { entity: user } = await createUser();
    const archiveAt = async (url: string) => {
      const { entity } = await createIntegration({
        name: `Archive at ${url}`,
        provider: 'archive',
        ownerModel: 'User',
        userId: user.id,
        configuration: { url },
      });
      return entity;
    };

    await expect(archiveAt('https://169.254.169.254/')).rejects.toThrow(
      'Integration URL must not target a private or internal address',
    );
    await expect(archiveAt('http://archive.example.com')).rejects.toThrow(
      'Integration URL must use https',
    );
    await expect(archiveAt('https://archive.example.com/?token=1')).rejects.toThrow(
      'Integration URL is not a valid base URL',
    );

    const atRoot = await archiveAt('https://Archive.Example.com///');
    expect(atRoot.configuration).toEqual({ url: 'https://archive.example.com/' });

    const underPath = await archiveAt('https://archive.example.com/team/archive');
    expect(underPath.configuration).toEqual({ url: 'https://archive.example.com/team/archive/' });
  });
});
