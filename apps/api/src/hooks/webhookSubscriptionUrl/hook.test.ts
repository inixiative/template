import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { clearHookRegistry, db } from '@template/db';
import { cleanupTouchedTables, createUser, createWebhookSubscription } from '@template/db/test';
import { registerHooks } from '#/hooks';

beforeEach(() => {
  clearHookRegistry();
  registerHooks();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const refused = 'Webhook URL must not target a private or internal address';

describe('webhookSubscriptionUrl hook', () => {
  it('holds the URL to the public URL policy on every way of writing it', async () => {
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

    const moved = await update({ url: { set: 'https://hooks.example.com/moved' } });
    expect(moved.url).toBe('https://hooks.example.com/moved');
    const paused = await update({ isActive: false });
    expect(paused.url).toBe('https://hooks.example.com/moved');
  });
});
