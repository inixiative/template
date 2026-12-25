import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  BillingAccount,
  BillingResource,
  Project,
  ProjectIntegration,
} from '@template/db/generated/client/client';
import {
  BillingAccountOwnerModel,
  BillingAccountSharing,
  BillingAccountStatus,
  BillingResourceResourceModel,
  InquiryStatus,
  InquiryType,
  ProjectOwnerModel,
  Role,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createBillingAccount,
  createBillingResource,
  createInquiry,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
} from '@template/db/test';
import type { BillableModel } from '#/modules/billingAccount/lib/billableModels';
import {
  type BillingScenario,
  billingAppFor,
  createBillingScenario,
  createBillingSetting,
  organizationOwned,
  spaceOwned,
} from '#/modules/billingAccount/tests/billingScenario';
import { del, get, parseSuccessBody, post } from '#tests/utils/request';

type Resolved = {
  status: BillingAccountStatus | null;
  source: 'billingResource' | 'ownerDefault' | null;
  resolvedFromModel: BillableModel | null;
  billingResourceId: string | null;
  billingAccount: BillingAccount | null;
};

describe('billing resources', () => {
  let scenario: BillingScenario;
  let ownerApp: ReturnType<typeof billingAppFor>;
  let memberApp: ReturnType<typeof billingAppFor>;
  let project: Project;
  let projectIntegration: ProjectIntegration;

  beforeEach(async () => {
    scenario = await createBillingScenario();
    ownerApp = billingAppFor(scenario.owner);
    memberApp = billingAppFor(scenario.member);
    const organizationId = scenario.organization.id;
    project = (
      await createProject({
        ownerModel: ProjectOwnerModel.Organization,
        organizationId,
        readAccess: 'tenant',
      })
    ).entity;
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId,
    });
    projectIntegration = (
      await createProjectIntegration({ projectId: project.id, integrationId: integration.id })
    ).entity;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const createAccount = async (data: Partial<BillingAccount> = {}) =>
    (await createBillingAccount({ ...organizationOwned(scenario), ...data })).entity;

  const assign = (
    app: ReturnType<typeof billingAppFor>,
    billingAccountId: string,
    resource: Record<string, unknown>,
  ) => app.request(post('/api/v1/billingResource', { billingAccountId, ...resource }));

  const assigned = async (response: Response) => {
    expect(response.status).toBe(201);
    return (await parseSuccessBody<BillingResource>(response)).data;
  };

  const resolve = async (
    app: ReturnType<typeof billingAppFor>,
    path: 'project' | 'projectIntegration' | 'organizationUser' | 'spaceUser' | 'space',
    id: string,
  ) => {
    const response = await app.request(get(`/api/v1/${path}/${id}/billingAccount/resolve`));
    expect(response.status).toBe(200);
    return (await parseSuccessBody<Resolved>(response)).data;
  };

  const projectResource = () => ({
    resourceModel: BillingResourceResourceModel.Project,
    resourceProjectId: project.id,
  });
  const memberResource = () => ({
    resourceModel: BillingResourceResourceModel.OrganizationUser,
    resourceOrganizationId: scenario.organization.id,
    resourceUserId: scenario.member.user.id,
  });

  describe('assigning an account', () => {
    it('lets a member use a shared account for themselves, never a private one', async () => {
      const hidden = await createAccount({ sharing: BillingAccountSharing.off });
      const shared = await createAccount({ sharing: BillingAccountSharing.on });
      expect((await assign(memberApp, hidden.id, memberResource())).status).toBe(403);
      await assigned(await assign(memberApp, shared.id, memberResource()));
      expect((await assign(memberApp, shared.id, projectResource())).status).toBe(403);
    });

    it('lets a member drop a private account assigned to them', async () => {
      const hidden = await createAccount({ sharing: BillingAccountSharing.off });
      const { id } = await assigned(await assign(ownerApp, hidden.id, memberResource()));
      expect((await memberApp.request(del(`/api/v1/billingResource/${id}`))).status).toBe(204);
    });

    it('stays deleted when its resource comes back, so nobody pays for it unasked', async () => {
      const account = await createAccount();
      const { id } = await assigned(
        await assign(ownerApp, account.id, {
          resourceModel: BillingResourceResourceModel.ProjectIntegration,
          resourceProjectIntegrationId: projectIntegration.id,
        }),
      );
      const where = { id: projectIntegration.id };
      await db.projectIntegration.update({ where, data: { deletedAt: new Date() } });
      await db.withDeleted(() =>
        db.projectIntegration.update({ where, data: { deletedAt: null } }),
      );
      expect(await db.projectIntegration.findUnique({ where })).not.toBeNull();
      expect(await db.billingResource.findUnique({ where: { id } })).toBeNull();
    });

    it('replaces the account a resource already has', async () => {
      const first = await createAccount();
      const second = await createAccount();
      const replaced = await assigned(await assign(ownerApp, first.id, projectResource()));
      const current = await assigned(await assign(ownerApp, second.id, projectResource()));

      const rows = await db.billingResource.findMany({ where: { resourceProjectId: project.id } });
      expect(rows.map(({ id }) => id)).toEqual([current.id]);
      const old = await db.withDeleted(() =>
        db.billingResource.findUnique({ where: { id: replaced.id } }),
      );
      expect(old?.deletedAt).not.toBeNull();
    });

    it('leaves one row when two assignments of one resource race', async () => {
      const account = await createAccount();
      const responses = await Promise.all([
        assign(ownerApp, account.id, projectResource()),
        assign(ownerApp, account.id, projectResource()),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([201, 201]);
      const count = await db.billingResource.count({ where: { resourceProjectId: project.id } });
      expect(count).toBe(1);
    });

    it('refuses a resource outside the account owner', async () => {
      const { entity: otherOrganization } = await createOrganization();
      const { entity: otherMembership } = await createOrganizationUser({
        organizationId: otherOrganization.id,
        userId: scenario.owner.user.id,
        role: Role.owner,
      });
      const foreign = await createAccount({ organizationId: otherOrganization.id });
      const app = billingAppFor(scenario.owner, [otherMembership]);
      expect((await assign(app, foreign.id, projectResource())).status).toBe(422);

      await createBillingSetting('Organization', scenario.organization, 'allowSpaceBilling');
      const spaceAccount = await createAccount(spaceOwned(scenario));
      expect((await assign(ownerApp, spaceAccount.id, projectResource())).status).toBe(422);
    });

    it('refuses an account whose owner the settings do not allow, and a changed assignment', async () => {
      const { organization, space } = scenario;
      const spaceAccount = await createAccount(spaceOwned(scenario));
      const spaceResource = {
        resourceModel: BillingResourceResourceModel.Space,
        resourceOrganizationId: organization.id,
        resourceSpaceId: space.id,
      };
      expect((await assign(ownerApp, spaceAccount.id, spaceResource)).status).toBe(403);

      const account = await createAccount();
      const { id } = await assigned(await assign(ownerApp, account.id, spaceResource));
      await expect(
        db.billingResource.update({ where: { id }, data: { billingAccountId: spaceAccount.id } }),
      ).rejects.toThrow('BillingResource.billingAccountId cannot change after create');
    });
  });

  describe('resolving who pays', () => {
    it('takes the nearest assigned account, else the owner default', async () => {
      const nothing = await resolve(ownerApp, 'project', project.id);
      expect(nothing).toEqual({
        status: null,
        source: null,
        resolvedFromModel: null,
        billingResourceId: null,
        billingAccount: null,
      });

      const { active, pastDue } = BillingAccountStatus;
      const ownerDefault = await createAccount({ isDefault: true, status: active });
      const forProject = await createAccount({ status: pastDue });
      const forIntegration = await createAccount({ status: active });

      expect(await resolve(ownerApp, 'projectIntegration', projectIntegration.id)).toMatchObject({
        source: 'ownerDefault',
        resolvedFromModel: 'Organization',
        billingAccount: { id: ownerDefault.id },
      });

      const onProject = await assigned(await assign(ownerApp, forProject.id, projectResource()));
      expect(await resolve(ownerApp, 'projectIntegration', projectIntegration.id)).toMatchObject({
        status: pastDue,
        source: 'billingResource',
        resolvedFromModel: 'Project',
        billingResourceId: onProject.id,
        billingAccount: { id: forProject.id },
      });

      const onIntegration = await assigned(
        await assign(ownerApp, forIntegration.id, {
          resourceModel: BillingResourceResourceModel.ProjectIntegration,
          resourceProjectIntegrationId: projectIntegration.id,
        }),
      );
      expect(await resolve(ownerApp, 'projectIntegration', projectIntegration.id)).toMatchObject({
        resolvedFromModel: 'ProjectIntegration',
        billingAccount: { id: forIntegration.id },
      });

      const removed = await ownerApp.request(del(`/api/v1/billingResource/${onIntegration.id}`));
      expect(removed.status).toBe(204);
      expect(await resolve(ownerApp, 'projectIntegration', projectIntegration.id)).toMatchObject({
        resolvedFromModel: 'Project',
      });
    });

    it('tells a reader who cannot see the account its status and where it came from, not which account', async () => {
      const account = await createAccount({ isDefault: true, status: BillingAccountStatus.active });
      const resolved = await resolve(memberApp, 'project', project.id);
      expect(resolved).toMatchObject({
        status: account.status,
        source: 'ownerDefault',
        resolvedFromModel: 'Organization',
        billingAccount: null,
      });

      const { entity: hiddenProject } = await createProject({
        ownerModel: ProjectOwnerModel.User,
        userId: scenario.owner.user.id,
      });
      const refused = await memberApp.request(
        get(`/api/v1/project/${hiddenProject.id}/billingAccount/resolve`),
      );
      expect(refused.status).toBe(403);
    });

    it('walks a space member through their own, their membership, their space and their organization', async () => {
      const { organization, space, member } = scenario;
      const inOrganization = { organizationId: organization.id, userId: member.user.id };
      const isDefault = true;
      const { id } = member.spaceUser;
      const resolvedFrom = async () =>
        (await resolve(memberApp, 'spaceUser', id)).resolvedFromModel;

      await createAccount({ isDefault });
      expect(await resolvedFrom()).toBe('Organization');

      await createAccount({ ...spaceOwned(scenario), isDefault });
      expect(await resolvedFrom()).toBe('Organization');
      await createBillingSetting('Organization', organization, 'allowSpaceBilling');
      expect(await resolvedFrom()).toBe('Space');

      await createAccount({
        ownerModel: BillingAccountOwnerModel.OrganizationUser,
        ...inOrganization,
        isDefault,
      });
      await createBillingSetting('Organization', organization, 'allowOrganizationUserBilling');
      expect(await resolvedFrom()).toBe('OrganizationUser');

      await createAccount({
        ownerModel: BillingAccountOwnerModel.SpaceUser,
        ...inOrganization,
        spaceId: space.id,
        isDefault,
      });
      await createBillingSetting('Space', space, 'allowSpaceUserBilling');
      await createBillingSetting(
        'OrganizationUser',
        member.organizationUser,
        'allowSpaceUserBilling',
      );
      expect(await resolvedFrom()).toBe('SpaceUser');
    });
  });

  it('removes the assignments of an owner the settings stop allowing', async () => {
    const setting = await createBillingSetting(
      'Organization',
      scenario.organization,
      'allowSpaceBilling',
    );
    const spaceAccount = await createAccount(spaceOwned(scenario));
    const { entity: spaceProject } = await createProject({
      ...spaceOwned(scenario),
      ownerModel: ProjectOwnerModel.Space,
    });
    const { entity: ofSpace } = await createBillingResource({
      billingAccountId: spaceAccount.id,
      resourceModel: BillingResourceResourceModel.Project,
      resourceProjectId: spaceProject.id,
    });
    const { entity: ofOrganization } = await createBillingResource({
      billingAccountId: (await createAccount()).id,
      ...projectResource(),
    });

    await db.setting.update({ where: { id: setting.id }, data: { valueBoolean: false } });
    const remaining = await db.billingResource.findMany({
      where: { id: { in: [ofSpace.id, ofOrganization.id] } },
    });
    expect(remaining.map(({ id }) => id)).toEqual([ofOrganization.id]);
  });

  it("keeps a transferred space's own accounts paying and drops the old organization's", async () => {
    const { organization, space, owner } = scenario;
    await createBillingSetting('Organization', organization, 'allowSpaceBilling');
    const spaceAccount = await createAccount(spaceOwned(scenario));
    const { entity: spaceProject } = await createProject({
      ...spaceOwned(scenario),
      ownerModel: ProjectOwnerModel.Space,
    });
    const { entity: ofOldOrganization } = await createBillingResource({
      billingAccountId: (await createAccount()).id,
      resourceModel: BillingResourceResourceModel.Project,
      resourceProjectId: spaceProject.id,
    });
    const { entity: ofSpace } = await createBillingResource({
      billingAccountId: spaceAccount.id,
      resourceModel: BillingResourceResourceModel.Space,
      resourceOrganizationId: organization.id,
      resourceSpaceId: space.id,
    });

    const { entity: newOrganization } = await createOrganization();
    await createBillingSetting('Organization', newOrganization, 'allowSpaceBilling');
    const { entity: newMembership } = await createOrganizationUser({
      organizationId: newOrganization.id,
      userId: owner.user.id,
      role: Role.owner,
    });
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.transferSpace,
      status: InquiryStatus.sent,
      sourceModel: 'Space',
      sourceOrganizationId: organization.id,
      sourceSpaceId: space.id,
      sourceId: space.id,
      targetModel: 'Organization',
      targetOrganizationId: newOrganization.id,
      targetId: newOrganization.id,
      content: { slug: `${space.slug}-moved` },
    });
    const approved = await billingAppFor(owner, [newMembership]).request(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: InquiryStatus.approved,
        explanation: 'approved transfer',
      }),
    );
    expect(approved.status).toBe(200);

    const remaining = await db.billingResource.findMany({
      where: { id: { in: [ofOldOrganization.id, ofSpace.id] } },
    });
    expect(remaining).toMatchObject([
      { id: ofSpace.id, resourceOrganizationId: newOrganization.id },
    ]);
  });
});
