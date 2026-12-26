import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  Integration,
  IntegrationFamily,
  Organization,
  OrganizationUser,
  Project,
  ProjectIntegration,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  AuditAction,
  AuditSubjectModel,
  InquiryStatus,
  InquiryType,
  Role,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createInquiry,
  createIntegration,
  createIntegrationFamily,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { INTEGRATION_ONE_PER } from '@template/shared/integrations/integrationOnePer';
import { inquiryRouter } from '#/modules/inquiry';
import { integrationRouter } from '#/modules/integration';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { projectRouter } from '#/modules/project';
import {
  adminProjectIntegrationRouter,
  projectIntegrationRouter,
} from '#/modules/projectIntegration';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseSuccessBody, post } from '#tests/utils/request';

const appFor = (
  user: User,
  organizationUsers: OrganizationUser[],
  spaceUsers: SpaceUser[] = [],
  options?: { superadmin?: boolean },
) =>
  createTestApp({
    mockUser: options?.superadmin ? { ...user, platformRole: 'superadmin' } : user,
    mockOrganizationUsers: organizationUsers,
    mockSpaceUsers: spaceUsers,
    mount: [
      (app) => app.route('/api/v1/project', projectRouter),
      (app) => app.route('/api/v1/organization', organizationRouter),
      (app) => app.route('/api/v1/organizationUser', organizationUserRouter),
      (app) => app.route('/api/v1/integration', integrationRouter),
      (app) => app.route('/api/v1/projectIntegration', projectIntegrationRouter),
      (app) => app.route('/api/v1/inquiry', inquiryRouter),
      (app) => app.route('/api/admin/projectIntegration', adminProjectIntegrationRouter),
    ],
  });

describe('ProjectIntegration CRUD, tenant boundary hook, ReBAC, AuditLog, and space transfer', () => {
  let owner: User;
  let organization: Organization;
  let ownerMember: OrganizationUser;
  let space: Space;
  let ownerSpaceMember: SpaceUser;
  let orgProject: Project;
  let orgIntegration: Integration;
  let ownerApp: ReturnType<typeof createTestApp>;

  beforeEach(async () => {
    const created = await createOrganizationUser({ role: Role.owner });
    ownerMember = created.entity;
    owner = created.context.user;
    organization = created.context.organization;
    space = (await createSpace({}, { organization })).entity;
    ownerSpaceMember = (
      await createSpaceUser(
        { role: Role.owner },
        { organization, user: owner, organizationUser: ownerMember, space },
      )
    ).entity;
    orgProject = (
      await createProject({ ownerModel: 'Organization', organizationId: organization.id })
    ).entity;
    orgIntegration = (
      await createIntegration({ ownerModel: 'Organization', organizationId: organization.id })
    ).entity;
    ownerApp = appFor(owner, [ownerMember], [ownerSpaceMember]);
  });

  afterEach(async () => {
    await cleanupTouchedTables(ownerApp.db);
  });

  it('creates, lists, reads, admin-lists, links twice to the same row, soft-deletes, revives on re-link, and audits ProjectIntegration with parent tenancy', async () => {
    const createdRes = await ownerApp.fetch(
      post(`/api/v1/project/${orgProject.id}/projectIntegrations`, {
        integrationId: orgIntegration.id,
      }),
    );
    expect(createdRes.status).toBe(201);
    const { data: link } = await parseSuccessBody<ProjectIntegration>(createdRes);
    expect(link.projectId).toBe(orgProject.id);
    expect(link.integrationId).toBe(orgIntegration.id);

    const twice = await ownerApp.fetch(
      post(`/api/v1/project/${orgProject.id}/projectIntegrations`, {
        integrationId: orgIntegration.id,
      }),
    );
    expect((await parseSuccessBody<ProjectIntegration>(twice)).data.id).toBe(link.id);

    // List under project
    const listRes = await ownerApp.fetch(
      get(`/api/v1/project/${orgProject.id}/projectIntegrations`),
    );
    expect(listRes.status).toBe(200);
    const { data: listed } = await parseSuccessBody<ProjectIntegration[]>(listRes);
    expect(listed.map((r) => r.id)).toEqual([link.id]);

    // Read by ID
    const readRes = await ownerApp.fetch(get(`/api/v1/projectIntegration/${link.id}`));
    expect(readRes.status).toBe(200);

    // Admin paginated listing
    const superadminApp = appFor(owner, [ownerMember], [ownerSpaceMember], { superadmin: true });
    const unmatchedList = await ownerApp.fetch(
      get(`/api/v1/project/${orgProject.id}/projectIntegrations?search=${orgIntegration.id}`),
    );
    expect((await parseSuccessBody<ProjectIntegration[]>(unmatchedList)).data).toEqual([]);

    const adminList = await superadminApp.fetch(get('/api/admin/projectIntegration'));
    expect(adminList.status).toBe(200);
    const { data: adminRows } = await parseSuccessBody<ProjectIntegration[]>(adminList);
    expect(adminRows.some((r) => r.id === link.id)).toBe(true);

    const delRes = await ownerApp.fetch(del(`/api/v1/projectIntegration/${link.id}`));
    expect(delRes.status).toBe(204);
    expect((await ownerApp.fetch(get(`/api/v1/projectIntegration/${link.id}`))).status).toBe(404);

    const relinked = await ownerApp.fetch(
      post(`/api/v1/project/${orgProject.id}/projectIntegrations`, {
        integrationId: orgIntegration.id,
      }),
    );
    expect((await parseSuccessBody<ProjectIntegration>(relinked)).data).toMatchObject({
      id: link.id,
      deletedAt: null,
    });

    // AuditLog recorded create & delete with contextOrganizationId resolved through ProjectIntegration -> Project
    const logs = await ownerApp.db.auditLog.findMany({
      where: {
        subjectModel: AuditSubjectModel.ProjectIntegration,
        subjectProjectIntegrationId: link.id,
      },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((l) => l.action)).toEqual([
      AuditAction.create,
      AuditAction.delete,
      AuditAction.update,
    ]);
    expect(logs[0]?.contextOrganizationId).toBe(organization.id);
  });

  it('returns the integration and its family on every read of a link, without its configuration, to a reader who cannot read the integration', async () => {
    const ownedByOwner = {
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: owner.id,
    } as const;
    const { entity: project } = await createProject({ ...ownedByOwner, readAccess: 'tenant' });
    const { entity: integrationFamily } = await createIntegrationFamily({
      ...ownedByOwner,
      name: 'Google',
    });
    const { entity: drive } = await createIntegration({
      ...ownedByOwner,
      name: 'Drive',
      integrationFamilyId: integrationFamily.id,
      configuration: { url: 'https://drive.example.com' },
    });
    const { entity: calendar } = await createIntegration({ ...ownedByOwner, name: 'Calendar' });
    await createProjectIntegration({}, { project, integration: calendar });
    const linksPath = `/api/v1/project/${project.id}/projectIntegrations`;

    type LinkWithIntegration = ProjectIntegration & {
      integration: Integration & { integrationFamily: IntegrationFamily | null };
    };
    const expectDriveWithItsFamily = ({ integration }: LinkWithIntegration) => {
      expect(integration).toMatchObject({
        id: drive.id,
        name: 'Drive',
        integrationFamily: { id: integrationFamily.id, name: 'Google' },
      });
      expect(integration).not.toHaveProperty('configuration');
    };

    const linked = await parseSuccessBody<LinkWithIntegration>(
      await ownerApp.fetch(post(linksPath, { integrationId: drive.id })),
    );
    expectDriveWithItsFamily(linked.data);

    const { entity: member, context } = await createOrganizationUser(
      { role: Role.member },
      { organization },
    );
    const memberApp = appFor(context.user, [member]);
    expect((await memberApp.fetch(get(`/api/v1/integration/${drive.id}`))).status).toBe(403);

    const listed = await parseSuccessBody<LinkWithIntegration[]>(
      await memberApp.fetch(get(linksPath)),
    );
    expect(listed.data.map(({ integration }) => integration.name).sort()).toEqual([
      'Calendar',
      'Drive',
    ]);

    const byFamilyName = await parseSuccessBody<LinkWithIntegration[]>(
      await memberApp.fetch(get(`${linksPath}?search=google`)),
    );
    expect(byFamilyName.data).toHaveLength(1);
    expectDriveWithItsFamily(byFamilyName.data[0]!);

    const read = await parseSuccessBody<LinkWithIntegration>(
      await memberApp.fetch(get(`/api/v1/projectIntegration/${linked.data.id}`)),
    );
    expectDriveWithItsFamily(read.data);

    const superadminApp = appFor(owner, [ownerMember], [], { superadmin: true });
    const adminListed = await parseSuccessBody<LinkWithIntegration[]>(
      await superadminApp.fetch(
        get(`/api/admin/projectIntegration?searchFields[integration][id]=${drive.id}`),
      ),
    );
    expect(adminListed.data).toHaveLength(1);
    expectDriveWithItsFamily(adminListed.data[0]!);
  });

  it('enforces tenant-boundary DB hook: blocks cross-org, personal/org mixing, cross-user, and upward/sideways space leaks while allowing org integration on space project', async () => {
    const { entity: otherOrg } = await createOrganization();
    const { entity: otherOrgIntegration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: otherOrg.id,
    });
    const { entity: personalProject } = await createProject({
      ownerModel: 'User',
      userId: owner.id,
    });
    const { entity: otherUser } = await createUser();
    const { entity: otherUserIntegration } = await createIntegration({
      ownerModel: 'User',
      userId: otherUser.id,
    });
    const { entity: spaceAProject } = await createProject({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
    });
    const { entity: spaceAIntegration } = await createIntegration({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
    });
    const { entity: spaceB } = await createSpace({}, { organization });
    const { entity: spaceBProject } = await createProject({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: spaceB.id,
    });

    // Cross-org rejected
    await expect(
      createProjectIntegration({}, { project: orgProject, integration: otherOrgIntegration }),
    ).rejects.toThrow(/same organization/);

    // Personal project + Org integration rejected
    await expect(
      createProjectIntegration({}, { project: personalProject, integration: orgIntegration }),
    ).rejects.toThrow(/same organization/);

    // Cross-user personal rejected
    await expect(
      createProjectIntegration({}, { project: personalProject, integration: otherUserIntegration }),
    ).rejects.toThrow(/another person's Project/);

    // Space A integration cannot attach upward to Org project or sideways to Space B project
    await expect(
      createProjectIntegration({}, { project: orgProject, integration: spaceAIntegration }),
    ).rejects.toThrow(/same space/);
    await expect(
      createProjectIntegration({}, { project: spaceBProject, integration: spaceAIntegration }),
    ).rejects.toThrow(/same space/);

    // Org integration (spaceId: null) CAN attach to Space A project in the same org
    const { entity: allowed } = await createProjectIntegration(
      {},
      { project: spaceAProject, integration: orgIntegration },
    );
    expect(allowed.projectId).toBe(spaceAProject.id);
    expect(allowed.integrationId).toBe(orgIntegration.id);

    // OrganizationUser integration cannot attach upward to Org project (its provider is not one per user) or sideways to another user's OrgUser project
    const member1 = await createOrganizationUser({ role: Role.member }, { organization });
    const member2 = await createOrganizationUser({ role: Role.member }, { organization });
    const { entity: orgUser1Integration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: member1.context.user.id,
    });
    const { entity: orgUser2Project } = await createProject({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: member2.context.user.id,
    });
    const { entity: orgUser1Project } = await createProject({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: member1.context.user.id,
    });

    await expect(
      createProjectIntegration({}, { project: orgProject, integration: orgUser1Integration }),
    ).rejects.toThrow(/not from one person/);
    await expect(
      createProjectIntegration({}, { project: orgUser2Project, integration: orgUser1Integration }),
    ).rejects.toThrow(/another person's Project/);
    const { entity: sameOrgUserAllowed } = await createProjectIntegration(
      {},
      { project: orgUser1Project, integration: orgUser1Integration },
    );
    expect(sameOrgUserAllowed.projectId).toBe(orgUser1Project.id);

    // SpaceUser integration cannot attach upward to Space project or sideways to another user's SpaceUser project
    const spaceMember1 = await createSpaceUser(
      { role: Role.member },
      {
        organization,
        space,
        user: member1.context.user,
        organizationUser: member1.entity,
      },
    );
    const spaceMember2 = await createSpaceUser(
      { role: Role.member },
      {
        organization,
        space,
        user: member2.context.user,
        organizationUser: member2.entity,
      },
    );
    const { entity: spaceUser1Integration } = await createIntegration({
      ownerModel: 'SpaceUser',
      organizationId: organization.id,
      spaceId: space.id,
      userId: spaceMember1.context.user.id,
    });
    const { entity: spaceUser2Project } = await createProject({
      ownerModel: 'SpaceUser',
      organizationId: organization.id,
      spaceId: space.id,
      userId: spaceMember2.context.user.id,
    });
    const { entity: spaceUser1Project } = await createProject({
      ownerModel: 'SpaceUser',
      organizationId: organization.id,
      spaceId: space.id,
      userId: spaceMember1.context.user.id,
    });

    await expect(
      createProjectIntegration({}, { project: spaceAProject, integration: spaceUser1Integration }),
    ).rejects.toThrow(/not from one person/);
    await expect(
      createProjectIntegration(
        {},
        { project: spaceUser2Project, integration: spaceUser1Integration },
      ),
    ).rejects.toThrow(/another person's Project/);
    const { entity: sameSpaceUserAllowed } = await createProjectIntegration(
      {},
      { project: spaceUser1Project, integration: spaceUser1Integration },
    );
    expect(sameSpaceUserAllowed.projectId).toBe(spaceUser1Project.id);

    // Updating projectId or integrationId on an existing ProjectIntegration is refused with 422
    await expect(
      ownerApp.db.projectIntegration.update({
        where: { id: allowed.id },
        data: { projectId: orgProject.id },
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      ownerApp.db.projectIntegration.update({
        where: { id: allowed.id },
        data: { integrationId: spaceAIntegration.id },
      }),
    ).rejects.toMatchObject({ status: 422 });

    // Batched createManyAndReturn validates one project with many integrations via IN queries
    const { entity: secondOrgIntegration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
    });
    const bulkCreated = await ownerApp.db.projectIntegration.createManyAndReturn({
      data: [
        { projectId: orgProject.id, integrationId: orgIntegration.id },
        { projectId: orgProject.id, integrationId: secondOrgIntegration.id },
      ],
    });
    expect(bulkCreated).toHaveLength(2);

    await expect(
      ownerApp.db.projectIntegration.createManyAndReturn({
        data: [
          { projectId: spaceAProject.id, integrationId: secondOrgIntegration.id },
          { projectId: spaceAProject.id, integrationId: otherOrgIntegration.id },
        ],
      }),
    ).rejects.toThrow(/same organization/);
  });

  it('enforces ReBAC: member cannot link org project, member can link own member project to org integration, and org admin can delete that link', async () => {
    const memberCreated = await createOrganizationUser({ role: Role.member }, { organization });
    const adminCreated = await createOrganizationUser({ role: Role.admin }, { organization });
    const memberApp = appFor(memberCreated.context.user, [memberCreated.entity]);
    const adminApp = appFor(adminCreated.context.user, [adminCreated.entity]);

    // Member lacks project:manage on orgProject -> 403
    expect(
      (
        await memberApp.fetch(
          post(`/api/v1/project/${orgProject.id}/projectIntegrations`, {
            integrationId: orgIntegration.id,
          }),
        )
      ).status,
    ).toBe(403);

    // Member owns memberProject and has integration:operate on orgIntegration -> 201
    const { entity: memberProject } = await createProject({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: memberCreated.context.user.id,
    });
    const linkRes = await memberApp.fetch(
      post(`/api/v1/project/${memberProject.id}/projectIntegrations`, {
        integrationId: orgIntegration.id,
      }),
    );
    expect(linkRes.status).toBe(201);
    const { data: memberLink } = await parseSuccessBody<ProjectIntegration>(linkRes);

    // Org admin manages orgIntegration -> can delete the link via integration:manage!
    expect((await adminApp.fetch(del(`/api/v1/projectIntegration/${memberLink.id}`))).status).toBe(
      204,
    );
  });

  it('space transfer from Org A to Org B tombstones Org A ProjectIntegration links while preserving space-scoped integration links', async () => {
    const { entity: orgBOwnerMember, context: orgBCtx } = await createOrganizationUser({
      role: Role.owner,
    });
    const orgB = orgBCtx.organization;
    const orgBApp = appFor(orgBCtx.user, [orgBOwnerMember]);

    const { entity: spaceProject } = await createProject({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
    });
    const { entity: spaceIntegration } = await createIntegration({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
    });

    const { entity: orgLink } = await createProjectIntegration(
      {},
      { project: spaceProject, integration: orgIntegration },
    );
    const { entity: spaceLink } = await createProjectIntegration(
      {},
      { project: spaceProject, integration: spaceIntegration },
    );

    const { entity: transferInquiry } = await createInquiry({
      type: InquiryType.transferSpace,
      status: InquiryStatus.sent,
      sourceModel: 'Space',
      sourceId: space.id,
      sourceOrganizationId: organization.id,
      sourceSpaceId: space.id,
      targetModel: 'Organization',
      targetId: orgB.id,
      targetOrganizationId: orgB.id,
      content: { slug: space.slug },
    });

    const resolveRes = await orgBApp.fetch(
      post(`/api/v1/inquiry/${transferInquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(transferInquiry.updatedAt).toISOString(),
        status: InquiryStatus.approved,
      }),
    );
    expect(resolveRes.status).toBe(200);

    // Org A integration link is tombstoned; Space integration link survives in Org B!
    const notDeletedOrgLink = await ownerApp.db.projectIntegration.findFirst({
      where: { id: orgLink.id },
    });
    expect(notDeletedOrgLink).toBeNull();

    const tombstonedOrgLink = await ownerApp.db.withDeleted(() =>
      ownerApp.db.projectIntegration.findUnique({ where: { id: orgLink.id } }),
    );
    expect(tombstonedOrgLink?.deletedAt).toBeInstanceOf(Date);

    const survivingSpaceLink = await ownerApp.db.projectIntegration.findFirst({
      where: { id: spaceLink.id },
    });
    expect(survivingSpaceLink).not.toBeNull();
  });

  it('a one-per-project provider takes one live link per project: another integration of it is 409, re-linking the same one is not', async () => {
    INTEGRATION_ONE_PER.linear = ['project'];
    try {
      const linearFor = async () =>
        (
          await createIntegration({
            ownerModel: 'Organization',
            organizationId: organization.id,
            provider: 'linear',
          })
        ).entity;
      const [first, second] = [await linearFor(), await linearFor()];
      const link = (integrationId: string) =>
        ownerApp.fetch(
          post(`/api/v1/project/${orgProject.id}/projectIntegrations`, { integrationId }),
        );

      expect((await link(first.id)).status).toBe(201);
      expect((await link(second.id)).status).toBe(409);
      expect((await link(first.id)).status).toBe(201);
    } finally {
      delete INTEGRATION_ONE_PER.linear;
    }
  });

  describe('a provider with one link on a project for each user', () => {
    beforeEach(() => {
      INTEGRATION_ONE_PER.linear = ['projectPerUser'];
    });
    afterEach(() => {
      delete INTEGRATION_ONE_PER.linear;
    });

    type Person = { user: User; member: OrganizationUser };

    const memberOf = async (): Promise<Person> => {
      const { entity, context } = await createOrganizationUser(
        { role: Role.member },
        { organization },
      );
      return { user: context.user, member: entity };
    };
    const integrationOf = async (person?: Person, provider: 'linear' | 'slack' = 'linear') =>
      (
        await createIntegration({
          ownerModel: person ? 'OrganizationUser' : 'Organization',
          organizationId: organization.id,
          userId: person?.user.id ?? null,
          provider,
        })
      ).entity;
    const createOpenProject = async () =>
      (
        await createProject({
          ownerModel: 'Organization',
          organizationId: organization.id,
          readAccess: 'tenant',
          operateAccess: 'tenant',
        })
      ).entity;

    it('a member links their own to a project they may operate: one each, beside one shared', async () => {
      const [admin, one, two] = [
        { user: owner, member: ownerMember },
        await memberOf(),
        await memberOf(),
      ];
      const project = await createOpenProject();
      const link = async (
        { user, member }: Person,
        { id: integrationId }: Integration,
        projectId = project.id,
      ) =>
        (
          await appFor(user, [member]).fetch(
            post(`/api/v1/project/${projectId}/projectIntegrations`, { integrationId }),
          )
        ).status;
      const ones = await integrationOf(one);

      expect(await link(one, ones)).toBe(201);
      expect(await link(one, ones)).toBe(201);
      expect(await link(two, await integrationOf(two))).toBe(201);
      expect(await link(admin, await integrationOf())).toBe(201);

      expect(await link(one, await integrationOf(one))).toBe(409);
      expect(await link(admin, await integrationOf())).toBe(409);

      expect(await link(one, ones, orgProject.id)).toBe(403);
      for (const person of [one, admin])
        expect(await link(person, await integrationOf(person, 'slack'))).toBe(422);
      expect(await link(admin, await integrationOf(two))).toBe(403);
    });

    it('attaches upward from a space too, never out of it', async () => {
      const { entity: spaceProject } = await createProject({
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
      });
      const { entity: integration } = await createIntegration({
        ownerModel: 'SpaceUser',
        organizationId: organization.id,
        spaceId: space.id,
        userId: owner.id,
        provider: 'linear',
      });
      const { entity: link } = await createProjectIntegration(
        {},
        { project: spaceProject, integration },
      );
      expect(link.projectId).toBe(spaceProject.id);
      await expect(
        createProjectIntegration({}, { project: orgProject, integration }),
      ).rejects.toThrow(/same space/);
    });

    it("an admin can remove a member's link, and a coworker only sees whose it is", async () => {
      const [person, coworker] = [await memberOf(), await memberOf()];
      const project = await createOpenProject();
      const integration = await integrationOf(person);
      const { entity: link } = await createProjectIntegration({}, { project, integration });
      const coworkerApp = appFor(coworker.user, [coworker.member]);

      const response = await coworkerApp.fetch(
        get(`/api/v1/project/${project.id}/projectIntegrations`),
      );
      expect(response.status).toBe(200);
      const { data } = await parseSuccessBody<{ integration: unknown }[]>(response);
      expect(data.map((row) => row.integration)).toMatchObject([
        {
          id: integration.id,
          name: integration.name,
          provider: 'linear',
          ownerModel: 'OrganizationUser',
          userId: person.user.id,
          organizationId: organization.id,
          spaceId: null,
          user: { id: person.user.id, name: person.user.name },
        },
      ]);
      expect(data[0]?.integration).not.toHaveProperty('configuration');

      const remove = async (app: ReturnType<typeof createTestApp>) =>
        (await app.fetch(del(`/api/v1/projectIntegration/${link.id}`))).status;
      expect(await remove(coworkerApp)).toBe(403);
      expect(await remove(ownerApp)).toBe(204);
    });
  });

  it('a public project keeps the names of whoever linked to it from callers outside its organization', async () => {
    const { entity: project } = await createProject({
      ownerModel: 'Organization',
      organizationId: organization.id,
      readAccess: 'public',
    });
    await createProjectIntegration({}, { project, integration: orgIntegration });
    const [viewer, stranger] = [
      await createOrganizationUser({ role: Role.viewer }, { organization }),
      await createOrganizationUser({ role: Role.owner }),
    ];
    const read = async (app: ReturnType<typeof createTestApp>, path = '') =>
      (await app.fetch(get(`/api/v1/project/${project.id}${path}`))).status;
    const strangerApp = appFor(stranger.context.user, [stranger.entity]);
    const signedOutApp = createTestApp({
      mount: [(app) => app.route('/api/v1/project', projectRouter)],
    });

    for (const outside of [strangerApp, signedOutApp]) {
      expect(await read(outside)).toBe(200);
      expect(await read(outside, '/projectIntegrations')).toBe(403);
    }
    expect(await read(appFor(viewer.context.user, [viewer.entity]), '/projectIntegrations')).toBe(
      200,
    );
  });

  it('reviving a one-per-owner + one-per-project integration keeps links on free projects and leaves taken projects tombstoned', async () => {
    INTEGRATION_ONE_PER.linear = ['owner', 'project'];
    try {
      const { entity: freeProject } = await createProject({
        ownerModel: 'Organization',
        organizationId: organization.id,
      });
      const { entity: takenProject } = await createProject({
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
      });
      const { entity: secondTakenProject } = await createProject({
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
      });
      const { entity: orgLinear } = await createIntegration({
        ownerModel: 'Organization',
        organizationId: organization.id,
        provider: 'linear',
      });
      const { entity: freeLink } = await createProjectIntegration(
        {},
        { project: freeProject, integration: orgLinear },
      );
      const { entity: takenLink } = await createProjectIntegration(
        {},
        { project: takenProject, integration: orgLinear },
      );
      const { entity: secondTakenLink } = await createProjectIntegration(
        {},
        { project: secondTakenProject, integration: orgLinear },
      );

      // Tombstone the integration (cascades all three project links)
      await ownerApp.db.integration.update({
        where: { id: orgLinear.id },
        data: { deletedAt: new Date() },
      });

      // Another linear integration claims both taken projects while orgLinear is tombstoned
      const { entity: spaceLinear } = await createIntegration({
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
        provider: 'linear',
      });
      await createProjectIntegration({}, { project: takenProject, integration: spaceLinear });
      await createProjectIntegration({}, { project: secondTakenProject, integration: spaceLinear });

      // Re-creating the org-owned linear integration via POST /organization/:id/integrations revives orgLinear
      const reviveRes = await ownerApp.fetch(
        post(`/api/v1/organization/${organization.id}/integrations`, {
          provider: 'linear',
          name: 'Linear Revived',
          role: 'admin',
        }),
      );
      expect(reviveRes.status).toBe(201);
      const { data: revived } = await parseSuccessBody<Integration>(reviveRes);
      expect(revived.id).toBe(orgLinear.id);

      const liveFreeLink = await ownerApp.db.projectIntegration.findFirst({
        where: { id: freeLink.id },
      });
      expect(liveFreeLink).not.toBeNull();

      const liveTakenLinks = await ownerApp.db.projectIntegration.findMany({
        where: { id: { in: [takenLink.id, secondTakenLink.id] } },
      });
      expect(liveTakenLinks).toEqual([]);
    } finally {
      delete INTEGRATION_ONE_PER.linear;
    }
  });

  it('reconnecting a deleted OrganizationUser integration never revives a link to a space project transferred to another organization', async () => {
    INTEGRATION_ONE_PER.linear = ['owner', 'projectPerUser'];
    try {
      const { entity: orgBOwnerMember, context: orgBCtx } = await createOrganizationUser({
        role: Role.owner,
      });
      const orgB = orgBCtx.organization;
      const orgBApp = appFor(orgBCtx.user, [orgBOwnerMember]);

      const { entity: spaceProject } = await createProject({
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
      });
      const { entity: memberIntegration } = await createIntegration({
        ownerModel: 'OrganizationUser',
        organizationId: organization.id,
        userId: owner.id,
        provider: 'linear',
      });
      const { entity: crossOrgLink } = await createProjectIntegration(
        {},
        { project: spaceProject, integration: memberIntegration },
      );

      await ownerApp.db.integration.update({
        where: { id: memberIntegration.id },
        data: { deletedAt: new Date() },
      });

      const { entity: transferInquiry } = await createInquiry({
        type: InquiryType.transferSpace,
        status: InquiryStatus.sent,
        sourceModel: 'Space',
        sourceId: space.id,
        sourceOrganizationId: organization.id,
        sourceSpaceId: space.id,
        targetModel: 'Organization',
        targetId: orgB.id,
        targetOrganizationId: orgB.id,
        content: { slug: space.slug },
      });
      const resolveRes = await orgBApp.fetch(
        post(`/api/v1/inquiry/${transferInquiry.id}/resolve`, {
          expectedUpdatedAt: new Date(transferInquiry.updatedAt).toISOString(),
          status: InquiryStatus.approved,
        }),
      );
      expect(resolveRes.status).toBe(200);

      const reviveRes = await ownerApp.fetch(
        post(`/api/v1/organizationUser/${ownerMember.id}/integrations`, {
          provider: 'linear',
          name: 'Linear Revived After Transfer',
          role: 'viewer',
        }),
      );
      expect(reviveRes.status).toBe(201);
      const { data: revived } = await parseSuccessBody<Integration>(reviveRes);
      expect(revived.id).toBe(memberIntegration.id);

      const liveLink = await ownerApp.db.projectIntegration.findFirst({
        where: { id: crossOrgLink.id },
      });
      expect(liveLink).toBeNull();
    } finally {
      delete INTEGRATION_ONE_PER.linear;
    }
  });
});
