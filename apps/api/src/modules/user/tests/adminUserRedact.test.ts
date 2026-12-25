import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { User } from '@template/db/generated/client/client';
import {
  BillingAccountOwnerModel,
  ContactOwnerModel,
  ContactType,
  PlatformRole,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createBillingAccount,
  createContact,
  createOrganizationUser,
  createToken,
  createUser,
} from '@template/db/test';
import { adminRouter } from '#/routes/admin';
import { createTestApp } from '#tests/createTestApp';
import { post } from '#tests/utils/request';

describe('POST /api/admin/user/:id/redact', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let superadmin: User;

  beforeEach(async () => {
    const { entity } = await createUser({ platformRole: PlatformRole.superadmin });
    superadmin = entity;

    const harness = createTestApp({
      mockUser: superadmin,
      mount: [(app) => app.route('/api/admin', adminRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('redacts user data and deletes the user tokens', async () => {
    const { entity: targetUser, context } = await createUser();
    await createToken({ ownerModel: 'User' }, context);

    const response = await fetch(post(`/api/admin/user/${targetUser.id}/redact`, {}));
    expect(response.status).toBe(204);

    const redactedUser = await db.withDeleted(() =>
      db.user.findUnique({ where: { id: targetUser.id } }),
    );
    expect(redactedUser?.email).toBe(`deleted-${targetUser.id}@deleted.null`);
    expect(redactedUser?.name).toBe('[DELETED]');
    expect(redactedUser?.deletedAt).not.toBeNull();

    const tokens = await db.token.findMany({ where: { userId: targetUser.id } });
    expect(tokens.length).toBe(0);
  });

  it('soft deletes orgs where user is only member', async () => {
    const { entity: _orgUser, context } = await createOrganizationUser();
    const org = context.organization;
    const targetUser = context.user;

    await fetch(post(`/api/admin/user/${targetUser.id}/redact`, {}));

    const deletedOrg = await db.withDeleted(() =>
      db.organization.findUnique({ where: { id: org.id } }),
    );
    expect(deletedOrg).not.toBeNull();
    expect(deletedOrg?.deletedAt).not.toBeNull();
  });

  it('scrubs every billing account of the user, deleted ones included', async () => {
    const { entity: member } = await createOrganizationUser();
    const { userId, organizationId } = member;
    const { User, OrganizationUser } = BillingAccountOwnerModel;
    await createBillingAccount({
      ownerModel: User,
      userId,
      paymentMethodType: 'card',
      paymentMethodBrand: 'visa',
      paymentMethodLast4: '4242',
      paymentMethodExpMonth: 12,
      paymentMethodExpYear: 2029,
    });
    await createBillingAccount({ ownerModel: User, userId, deletedAt: new Date() });
    await createBillingAccount({ ownerModel: OrganizationUser, userId, organizationId });

    await fetch(post(`/api/admin/user/${userId}/redact`, {}));

    const accounts = await db.withDeleted(() => db.billingAccount.findMany({ where: { userId } }));
    expect(accounts).toHaveLength(3);
    for (const account of accounts) {
      expect(account).toMatchObject({
        name: '[DELETED]',
        billingEmail: `deleted-${userId}@deleted.null`,
        paymentMethodType: null,
        paymentMethodBrand: null,
        paymentMethodLast4: null,
        paymentMethodExpMonth: null,
        paymentMethodExpYear: null,
      });
      expect(account.deletedAt).not.toBeNull();
    }
  });

  it('redacts contacts — soft-deletes + scrubs value via registry.redact', async () => {
    const { entity: targetUser } = await createUser();
    const { entity: emailContact } = await createContact({
      ownerModel: ContactOwnerModel.User,
      userId: targetUser.id,
      type: ContactType.email,
      value: { address: 'sensitive@example.com' },
    });
    const { entity: whatsappContact } = await createContact({
      ownerModel: ContactOwnerModel.User,
      userId: targetUser.id,
      type: ContactType.whatsapp,
      value: { jid: '15559999999@s.whatsapp.net' },
    });

    await fetch(post(`/api/admin/user/${targetUser.id}/redact`, {}));

    const refreshed = await db.withDeleted(() =>
      db.contact.findMany({ where: { id: { in: [emailContact.id, whatsappContact.id] } } }),
    );
    expect(refreshed).toHaveLength(2);
    for (const c of refreshed) {
      expect(c.deletedAt).not.toBeNull();
      const serialized = JSON.stringify(c.value);
      expect(serialized).toContain(c.id);
      expect(serialized).not.toContain('sensitive@example.com');
      expect(serialized).not.toContain('15559999999');
    }
  });

  it('keeps org if other members exist', async () => {
    const { context } = await createOrganizationUser();
    const org = context.organization;
    const targetUser = context.user;

    const { entity: otherUser } = await createUser();
    await createOrganizationUser({ role: 'member' }, { user: otherUser, organization: org });

    await fetch(post(`/api/admin/user/${targetUser.id}/redact`, {}));

    const existingOrg = await db.organization.findUnique({ where: { id: org.id } });
    expect(existingOrg?.deletedAt).toBeNull();
  });
});
