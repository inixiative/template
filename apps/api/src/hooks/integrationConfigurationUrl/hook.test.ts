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

const CHANGE_REFUSED = 'Integration URL cannot change once set';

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

  it('lets configuration.url be set once, and refuses changing or clearing it afterwards', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'archive',
      configuration: {},
    });
    const update = (data: Parameters<typeof db.integration.update>[0]['data']) =>
      db.integration.update({ where: { id: integration.id }, data });

    const set = await update({ configuration: { url: 'https://archive.example.com/team' } });
    expect(set.configuration).toEqual({ url: 'https://archive.example.com/team/' });

    const renamed = await update({ name: 'Renamed Archive' });
    expect(renamed.name).toBe('Renamed Archive');
    expect(renamed.configuration).toEqual({ url: 'https://archive.example.com/team/' });

    const same = await update({ configuration: { url: 'https://ARCHIVE.example.com/team//' } });
    expect(same.configuration).toEqual({ url: 'https://archive.example.com/team/' });

    await expect(
      update({ configuration: { url: 'https://other.example.com/team' } }),
    ).rejects.toThrow(CHANGE_REFUSED);
    await expect(
      update({ configuration: { url: 'https://archive.example.com/' } }),
    ).rejects.toThrow(CHANGE_REFUSED);
    await expect(update({ configuration: {} })).rejects.toThrow(CHANGE_REFUSED);

    await expect(
      db.integration.upsert({
        where: { id: integration.id },
        create: {
          name: 'Unused',
          provider: 'archive',
          ownerModel: integration.ownerModel,
          userId: integration.userId,
          configuration: { url: 'https://other.example.com' },
        },
        update: { configuration: { url: 'https://other.example.com' } },
      }),
    ).rejects.toThrow(CHANGE_REFUSED);

    await expect(
      db.integration.updateManyAndReturn({
        where: { id: integration.id },
        data: { configuration: { url: 'https://other.example.com' } },
      }),
    ).rejects.toThrow(CHANGE_REFUSED);

    const stored = await db.integration.findUniqueOrThrow({ where: { id: integration.id } });
    expect(stored.configuration).toEqual({ url: 'https://archive.example.com/team/' });
  });
});
