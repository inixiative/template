import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import {
  BillingAccountOwnerModel,
  BillingAccountSharing,
  BillingAccountStatus,
  EntitlementResourceModel,
  EntitlementTargetModel,
} from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createBillingAccount, createEntitlement } from '@template/db/test';
import {
  type BillingMember,
  type BillingScenario,
  billingAppFor,
  createBillingScenario,
  createBillingSetting,
  installFakeBillingClient,
  organizationOwned,
} from '#/modules/billingAccount/tests/billingScenario';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

describe('billing accounts', () => {
  let scenario: BillingScenario;
  let ownerApp: ReturnType<typeof billingAppFor>;
  let memberApp: ReturnType<typeof billingAppFor>;
  let fakeBillingClient: ReturnType<typeof installFakeBillingClient>;

  beforeEach(async () => {
    fakeBillingClient = installFakeBillingClient();
    scenario = await createBillingScenario();
    ownerApp = billingAppFor(scenario.owner);
    memberApp = billingAppFor(scenario.member);
  });

  afterEach(async () => {
    fakeBillingClient.restore();
    await cleanupTouchedTables(db);
  });

  const organizationAccountsPath = () =>
    `/api/v1/organization/${scenario.organization.id}/billingAccounts`;

  const createAccountAt = async (
    app: ReturnType<typeof billingAppFor>,
    path: string,
    body: Record<string, unknown> = {},
  ) =>
    app.request(post(path, { name: 'Company card', billingEmail: 'billing@acme.test', ...body }));

  const listedIds = async (app: ReturnType<typeof billingAppFor>, path: string) => {
    const response = await app.request(get(path));
    expect(response.status).toBe(200);
    return (await parseSuccessBody<BillingAccount[]>(response)).data.map(({ id }) => id);
  };

  const createOrganizationAccount = async (data: Partial<BillingAccount> = {}) =>
    (await createBillingAccount({ ...organizationOwned(scenario), ...data })).entity;

  describe('the default account', () => {
    it('is the first account, moves only when another becomes it, and is deleted last', async () => {
      const first = await parseSuccessBody<BillingAccount>(
        await createAccountAt(ownerApp, organizationAccountsPath(), {
          billingEmail: 'Billing@Acme.TEST',
        }),
      );
      expect(first.data).toMatchObject({
        isDefault: true,
        status: BillingAccountStatus.incomplete,
        billingEmail: 'billing@acme.test',
      });
      expect(first.data).not.toHaveProperty('externalCustomerId');

      const second = await parseSuccessBody<BillingAccount>(
        await createAccountAt(ownerApp, organizationAccountsPath()),
      );
      expect(second.data.isDefault).toBe(false);

      const firstPath = `/api/v1/billingAccount/${first.data.id}`;
      const secondPath = `/api/v1/billingAccount/${second.data.id}`;
      expect((await ownerApp.request(patch(firstPath, { isDefault: false }))).status).toBe(422);
      expect((await ownerApp.request(del(firstPath))).status).toBe(422);

      expect((await ownerApp.request(patch(secondPath, { isDefault: true }))).status).toBe(200);
      expect(await listedIds(ownerApp, organizationAccountsPath())).toEqual([
        second.data.id,
        first.data.id,
      ]);
      expect((await ownerApp.request(del(firstPath))).status).toBe(204);
      expect((await ownerApp.request(del(secondPath))).status).toBe(204);
    });

    it('stays one per owner when two first accounts are created at once', async () => {
      const responses = await Promise.all([
        createAccountAt(ownerApp, organizationAccountsPath()),
        createAccountAt(ownerApp, organizationAccountsPath()),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([201, 201]);
      const defaults = await db.billingAccount.count({
        where: { ...organizationOwned(scenario), isDefault: true },
      });
      expect(defaults).toBe(1);
    });
  });

  it('lists the default account first, unless the request asks for another order', async () => {
    const second = await createOrganizationAccount({ name: 'A second card' });
    const first = await createOrganizationAccount({ name: 'B default card', isDefault: true });
    const path = organizationAccountsPath();
    expect(await listedIds(ownerApp, path)).toEqual([first.id, second.id]);
    expect(await listedIds(ownerApp, `${path}?orderBy=name:asc`)).toEqual([second.id, first.id]);
  });

  it('lets spaces, members and space members hold accounts only while the settings allow it', async () => {
    const { organization, space, member } = scenario;
    const spacePath = `/api/v1/space/${space.id}/billingAccounts`;
    const memberPath = `/api/v1/organizationUser/${member.organizationUser.id}/billingAccounts`;
    const spaceMemberPath = `/api/v1/spaceUser/${member.spaceUser.id}/billingAccounts`;

    expect((await createAccountAt(ownerApp, spacePath)).status).toBe(403);
    await createBillingSetting('Organization', organization, 'allowSpaceBilling');
    expect((await createAccountAt(ownerApp, spacePath)).status).toBe(201);

    expect((await createAccountAt(memberApp, memberPath)).status).toBe(403);
    await createBillingSetting('Organization', organization, 'allowOrganizationUserBilling');
    expect((await createAccountAt(memberApp, memberPath)).status).toBe(201);

    expect((await createAccountAt(memberApp, spaceMemberPath)).status).toBe(403);
    await createBillingSetting('Space', space, 'allowSpaceUserBilling');
    expect((await createAccountAt(memberApp, spaceMemberPath)).status).toBe(403);
    await createBillingSetting(
      'OrganizationUser',
      member.organizationUser,
      'allowSpaceUserBilling',
    );
    expect((await createAccountAt(memberApp, spaceMemberPath)).status).toBe(201);
  });

  it("keeps a member's own accounts from the organization's owner", async () => {
    const { organization, space, member } = scenario;
    await createBillingSetting('Organization', organization, 'allowOrganizationUserBilling');
    await createBillingSetting('Space', space, 'allowSpaceUserBilling');
    await createBillingSetting(
      'OrganizationUser',
      member.organizationUser,
      'allowSpaceUserBilling',
    );

    for (const path of [
      `/api/v1/organizationUser/${member.organizationUser.id}/billingAccounts`,
      `/api/v1/spaceUser/${member.spaceUser.id}/billingAccounts`,
    ]) {
      const { data: account } = await parseSuccessBody<BillingAccount>(
        await createAccountAt(memberApp, path),
      );
      const accountPath = `/api/v1/billingAccount/${account.id}`;
      expect((await ownerApp.request(get(accountPath))).status).toBe(403);
      expect((await ownerApp.request(del(accountPath))).status).toBe(403);
      expect(await listedIds(ownerApp, path)).toEqual([]);
      expect(await listedIds(memberApp, path)).toEqual([account.id]);
    }
  });

  describe('sharing with members', () => {
    it("follows the account's own choice, and the owner's setting when it inherits", async () => {
      const inherits = await createOrganizationAccount({ sharing: BillingAccountSharing.inherit });
      await createOrganizationAccount({ sharing: BillingAccountSharing.off });
      const shared = await createOrganizationAccount({ sharing: BillingAccountSharing.on });
      const path = organizationAccountsPath();
      expect(await listedIds(memberApp, path)).toEqual([shared.id]);

      const setting = await createBillingSetting(
        'Organization',
        scenario.organization,
        'shareBillingAccountsWithMembers',
      );
      expect(await listedIds(memberApp, path)).toEqual([inherits.id, shared.id]);

      await db.setting.update({ where: { id: setting.id }, data: { disabled: true } });
      expect(await listedIds(memberApp, path)).toEqual([shared.id]);

      await db.setting.update({ where: { id: setting.id }, data: { disabled: false } });
      expect(await listedIds(memberApp, path)).toEqual([inherits.id, shared.id]);

      await db.setting.update({ where: { id: setting.id }, data: { deletedAt: new Date() } });
      expect(await listedIds(memberApp, path)).toEqual([shared.id]);
    });

    it('lets a member read a shared account but not manage it, and an outsider do neither', async () => {
      const { id } = await createOrganizationAccount({ sharing: BillingAccountSharing.on });
      const path = `/api/v1/billingAccount/${id}`;
      expect((await memberApp.request(get(path))).status).toBe(200);
      expect((await memberApp.request(patch(path, { name: 'Mine' }))).status).toBe(403);

      const outsiderApp = billingAppFor((await createBillingScenario()).member);
      expect((await outsiderApp.request(get(path))).status).toBe(403);
    });

    it('never shares an account whose owner has no members', async () => {
      const { data: account } = await parseSuccessBody<BillingAccount>(
        await createAccountAt(memberApp, '/api/v1/me/billingAccounts', {
          sharing: BillingAccountSharing.on,
        }),
      );
      expect(account.isShared).toBe(false);
    });

    it('refuses one bulk update across accounts that resolve it differently', async () => {
      const { user } = scenario.owner;
      const organizationAccount = await createOrganizationAccount();
      const { entity: personal } = await createBillingAccount({
        ownerModel: BillingAccountOwnerModel.User,
        userId: user.id,
      });
      await expect(
        db.billingAccount.updateManyAndReturn({
          where: { id: { in: [organizationAccount.id, personal.id] } },
          data: { sharing: BillingAccountSharing.on },
        }),
      ).rejects.toThrow('resolve it differently');
    });
  });

  describe('entitlements', () => {
    const entitleMember = async (
      { organizationUser }: BillingMember,
      source: Record<string, unknown>,
    ) => {
      await createEntitlement({
        resource: EntitlementResourceModel.BillingAccount,
        actions: ['read'],
        targetModel: EntitlementTargetModel.OrganizationUser,
        targetId: organizationUser.id,
        targetOrganizationId: organizationUser.organizationId,
        targetUserId: organizationUser.userId,
        ...source,
      });
      return billingAppFor(scenario.member);
    };

    it('list a private account granted directly', async () => {
      const granted = await createOrganizationAccount();
      await createOrganizationAccount();
      const entitledApp = await entitleMember(scenario.member, {
        sourceModel: EntitlementResourceModel.BillingAccount,
        sourceId: granted.id,
        sourceBillingAccountId: granted.id,
      });
      expect(await listedIds(entitledApp, organizationAccountsPath())).toEqual([granted.id]);
    });

    it('list only the accounts that a grant on the organization narrows to', async () => {
      const { organization } = scenario;
      const matching = await createOrganizationAccount({ status: BillingAccountStatus.active });
      await createOrganizationAccount({ status: BillingAccountStatus.expired });
      const entitledApp = await entitleMember(scenario.member, {
        sourceModel: EntitlementResourceModel.Organization,
        sourceId: organization.id,
        sourceOrganizationId: organization.id,
        sourcePath: 'organization',
        where: {
          field: 'status',
          operator: Operator.equals,
          value: BillingAccountStatus.active,
        },
      });
      expect(await listedIds(entitledApp, organizationAccountsPath())).toEqual([matching.id]);
    });
  });

  it('sets up payment, opens the portal, syncs, and cancels at the provider on delete', async () => {
    const { data: account } = await parseSuccessBody<BillingAccount>(
      await createAccountAt(memberApp, '/api/v1/me/billingAccounts'),
    );
    const path = `/api/v1/billingAccount/${account.id}`;
    const returnUrl = 'https://app.example.com/billing';

    const portalBeforeSetup = await memberApp.request(
      post(`${path}/createPortalSession`, { returnUrl }),
    );
    expect(portalBeforeSetup.status).toBe(422);

    const setup = await memberApp.request(
      post(`${path}/createSetupSession`, { successUrl: `${returnUrl}?done=1`, returnUrl }),
    );
    expect((await parseSuccessBody<{ url: string }>(setup)).data.url).toEndWith('/setup');
    const portal = await memberApp.request(post(`${path}/createPortalSession`, { returnUrl }));
    expect((await parseSuccessBody<{ url: string }>(portal)).data.url).toEndWith('/portal');

    const synced = await memberApp.request(post(`${path}/sync`, {}));
    expect((await parseSuccessBody<BillingAccount>(synced)).data).toMatchObject({
      status: BillingAccountStatus.active,
      paymentMethodBrand: 'visa',
      paymentMethodLast4: '4242',
    });

    expect((await memberApp.request(del(path))).status).toBe(204);
    expect(fakeBillingClient.callsTo('cancelBillingAccount')).toEqual([
      { method: 'cancelBillingAccount', input: { billingAccountId: account.id } },
    ]);
    const deleted = await db.withDeleted(() =>
      db.billingAccount.findUnique({ where: { id: account.id } }),
    );
    expect(deleted).toMatchObject({ status: BillingAccountStatus.canceled, isDefault: false });
  });

  it('tells the provider about a changed name or email, and refuses a changed provider', async () => {
    const account = await createOrganizationAccount({
      isDefault: true,
      externalCustomerId: 'customer_1',
    });
    const response = await ownerApp.request(
      patch(`/api/v1/billingAccount/${account.id}`, { billingEmail: 'New@Acme.test' }),
    );
    expect(response.status).toBe(200);
    expect(fakeBillingClient.callsTo('updateCustomer')).toEqual([
      {
        method: 'updateCustomer',
        input: { externalCustomerId: 'customer_1', billingEmail: 'new@acme.test' },
      },
    ]);
    await expect(
      db.billingAccount.update({
        where: { id: account.id },
        data: { provider: account.provider },
      }),
    ).rejects.toThrow('BillingAccount.provider cannot change after create');
  });
});
