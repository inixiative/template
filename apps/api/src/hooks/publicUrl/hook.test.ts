import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { clearHookRegistry, db } from '@template/db';
import {
  cleanupTouchedTables,
  createIntegration,
  createUser,
  createWebhookSubscription,
} from '@template/db/test';
import { registerHooks } from '#/hooks';
import { PUBLIC_URL_MODELS } from '#/hooks/publicUrl/registry';
import { namesColumnOrPathIntoJsonColumn } from '#tests/utils/namesColumnOrPathIntoJsonColumn';

beforeEach(() => {
  clearHookRegistry();
  registerHooks();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('publicUrl hook', () => {
  it('names a column, or a path into a Json column, in every registry entry', () => {
    const misnamed = Object.entries(PUBLIC_URL_MODELS).flatMap(([model, publicUrlEntries]) =>
      publicUrlEntries
        .filter(({ path }) => !namesColumnOrPathIntoJsonColumn(model, path))
        .map(({ path }) => `${model}.${path}`),
    );

    expect(misnamed).toEqual([]);
  });

  it('holds a registered column to the public URL policy on every way of writing it', async () => {
    const refused = 'Webhook URL must not target a private or internal address';
    const { entity: user } = await createUser();
    const subscribeAt = (url: string) =>
      createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url,
        resourceModel: 'CustomerRelationship',
      });

    await expect(subscribeAt('https://169.254.169.254/hook')).rejects.toThrow(refused);
    await expect(subscribeAt('http://hooks.example.com/hook')).rejects.toThrow(
      'Webhook URL must use https',
    );

    const { entity: subscription } = await subscribeAt('https://hooks.example.com/hook');
    const update = (data: Parameters<typeof db.webhookSubscription.update>[0]['data']) =>
      db.webhookSubscription.update({ where: { id: subscription.id }, data });

    await expect(update({ url: 'https://localhost/hook' })).rejects.toThrow(refused);
    await expect(update({ url: { set: 'https://10.0.0.5/hook' } })).rejects.toThrow(refused);
    await expect(
      db.webhookSubscription.updateManyAndReturn({
        where: { id: subscription.id },
        data: { url: 'https://hooks.internal/hook' },
      }),
    ).rejects.toThrow(refused);

    await expect(update({ url: ['https://hooks.example.com/hook'] as never })).rejects.toThrow(
      'Webhook URL is not valid',
    );

    const moved = await update({ url: { set: 'https://hooks.example.com/moved?token=1' } });
    expect(moved.url).toBe('https://hooks.example.com/moved?token=1');
    const paused = await update({ isActive: false });
    expect(paused.url).toBe('https://hooks.example.com/moved?token=1');
  });

  it('stores a registered path into a Json column as its urlSchema parses it', async () => {
    const { entity: user } = await createUser();
    const archiveAt = async (url: unknown) => {
      const { entity } = await createIntegration({
        name: `Archive at ${url}`,
        provider: 'archive',
        ownerModel: 'User',
        userId: user.id,
        configuration: { url } as never,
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
      'Integration URL is not valid: Enter a valid http or https URL with no credentials, query or fragment',
    );
    await expect(archiveAt(8080)).rejects.toThrow('Integration URL is not valid');

    const atRoot = await archiveAt('https://Archive.Example.com///');
    expect(atRoot.configuration).toEqual({ url: 'https://archive.example.com/' });

    const underPath = await archiveAt('https://archive.example.com/team/archive');
    expect(underPath.configuration).toEqual({ url: 'https://archive.example.com/team/archive/' });

    const { entity: withoutUrl } = await createIntegration({
      provider: 'archive',
      ownerModel: 'User',
      userId: user.id,
      configuration: {},
    });
    expect(withoutUrl.configuration).toEqual({});
  });
});
