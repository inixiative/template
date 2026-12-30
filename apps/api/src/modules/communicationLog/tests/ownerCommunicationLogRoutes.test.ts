import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  CommunicationChannel,
  CommunicationLogOwnerModel,
  CommunicationStatus,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCommunicationComponentVersion,
  createCommunicationLog,
  createEmailComponent,
  createEmailTemplate,
  createOrganizationUser,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { communicationLogRouter } from '#/modules/communicationLog';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { spaceRouter } from '#/modules/space';
import { spaceUserRouter } from '#/modules/spaceUser';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/communicationLog', communicationLogRouter);
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/organizationUser', organizationUserRouter);
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/spaceUser', spaceUserRouter);
  },
];

type LensBody = {
  sourceValues: { model: string; field: string; options: { value: string; label?: string }[] }[];
};

const optionsOf = (lens: LensBody, model: string) =>
  lens.sourceValues.find((entry) => entry.model === model && entry.field === 'slug')?.options ?? [];

describe('owner-scoped communicationLog routes and query-scoped readLens', () => {
  let org: Organization;
  let space: Space;
  let ownerUser: User;
  let ownerOrgUser: OrganizationUser;
  let adminUser: User;
  let adminOrgUser: OrganizationUser;
  let memberUser: User;
  let memberOrgUser: OrganizationUser;
  let memberSpaceUser: SpaceUser;
  let viewerUser: User;
  let viewerOrgUser: OrganizationUser;
  let viewerSpaceUser: SpaceUser;
  let outsiderUser: User;

  const fetchAs = (
    user: User,
    organizationUsers: OrganizationUser[] = [],
    spaceUsers: SpaceUser[] = [],
  ) =>
    createTestApp({
      mockUser: user,
      mockOrganizationUsers: organizationUsers,
      mockSpaceUsers: spaceUsers,
      mount,
    }).fetch;

  beforeEach(async () => {
    const ownerSetup = await createOrganizationUser({ role: 'owner' });
    ownerOrgUser = ownerSetup.entity;
    ownerUser = ownerSetup.context.user;
    org = ownerSetup.context.organization;

    const adminSetup = await createOrganizationUser({ role: 'admin' }, { organization: org });
    adminOrgUser = adminSetup.entity;
    adminUser = adminSetup.context.user;

    const memberSetup = await createSpaceUser({ role: 'member' }, { organization: org });
    memberSpaceUser = memberSetup.entity;
    memberOrgUser = memberSetup.context.organizationUser;
    memberUser = memberSetup.context.user;
    space = memberSetup.context.space;

    const viewerOrgSetup = await createOrganizationUser({ role: 'viewer' }, { organization: org });
    viewerOrgUser = viewerOrgSetup.entity;
    viewerUser = viewerOrgSetup.context.user;
    const viewerSpaceSetup = await createSpaceUser(
      { role: 'viewer' },
      { organization: org, space, user: viewerUser, organizationUser: viewerOrgUser },
    );
    viewerSpaceUser = viewerSpaceSetup.entity;

    outsiderUser = (await createUser()).entity;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('isolates each owner tier strictly across me, organization, organizationUser, space, and spaceUser', async () => {
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.platform,
      address: 'platform@example.com',
      status: CommunicationStatus.sent,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.User,
      userId: memberUser.id,
      address: 'user@example.com',
      status: CommunicationStatus.sent,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.Organization,
      organizationId: org.id,
      address: 'org@example.com',
      status: CommunicationStatus.sent,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.OrganizationUser,
      organizationId: org.id,
      userId: memberUser.id,
      address: 'org-user@example.com',
      status: CommunicationStatus.sent,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.Space,
      organizationId: org.id,
      spaceId: space.id,
      address: 'space@example.com',
      status: CommunicationStatus.sent,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.SpaceUser,
      organizationId: org.id,
      spaceId: space.id,
      userId: memberUser.id,
      address: 'space-user@example.com',
      status: CommunicationStatus.sent,
    });

    const memberFetch = fetchAs(memberUser, [memberOrgUser], [memberSpaceUser]);
    const addresses = async (path: string) => {
      const response = await memberFetch(get(path));
      expect(response.status).toBe(200);
      return (await parseSuccessBody<{ address: string }[]>(response)).data.map(
        ({ address }) => address,
      );
    };

    expect(await addresses('/api/v1/me/communicationLogs')).toEqual(['user@example.com']);
    expect(await addresses(`/api/v1/organization/${org.id}/communicationLogs`)).toEqual([
      'org@example.com',
    ]);
    expect(
      await addresses(`/api/v1/organizationUser/${memberOrgUser.id}/communicationLogs`),
    ).toEqual(['org-user@example.com']);
    expect(await addresses(`/api/v1/space/${space.id}/communicationLogs`)).toEqual([
      'space@example.com',
    ]);
    expect(await addresses(`/api/v1/spaceUser/${memberSpaceUser.id}/communicationLogs`)).toEqual([
      'space-user@example.com',
    ]);
  });

  it('enforces operate on tenant outboxes, member privacy, polymorphic query validation, and platform superadmin gating', async () => {
    const anonFetch = createTestApp({ mount }).fetch;
    const viewerFetch = fetchAs(viewerUser, [viewerOrgUser], [viewerSpaceUser]);
    const adminFetch = fetchAs(adminUser, [adminOrgUser]);
    const ownerFetch = fetchAs(ownerUser, [ownerOrgUser]);
    const outsiderFetch = fetchAs(outsiderUser);

    expect(
      (await anonFetch(get('/api/v1/communicationLog/readLens?ownerModel=platform'))).status,
    ).toBe(401);
    expect(
      (await ownerFetch(get('/api/v1/communicationLog/readLens?ownerModel=Organization'))).status,
    ).toBe(422);
    expect(
      (
        await ownerFetch(
          get(`/api/v1/communicationLog/readLens?ownerModel=platform&organizationId=${org.id}`),
        )
      ).status,
    ).toBe(422);
    expect(
      (await ownerFetch(get('/api/v1/communicationLog/readLens?ownerModel=platform'))).status,
    ).toBe(403);
    expect(
      (await ownerFetch(get('/api/v1/communicationLog/readLens?ownerModel=admin'))).status,
    ).toBe(403);

    expect(
      (await viewerFetch(get(`/api/v1/organization/${org.id}/communicationLogs`))).status,
    ).toBe(403);
    expect((await viewerFetch(get(`/api/v1/space/${space.id}/communicationLogs`))).status).toBe(
      403,
    );
    expect(
      (await viewerFetch(get(`/api/v1/organizationUser/${viewerOrgUser.id}/communicationLogs`)))
        .status,
    ).toBe(200);
    expect(
      (await viewerFetch(get(`/api/v1/spaceUser/${viewerSpaceUser.id}/communicationLogs`))).status,
    ).toBe(200);

    expect(
      (await adminFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/communicationLogs`)))
        .status,
    ).toBe(403);
    expect(
      (await ownerFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/communicationLogs`)))
        .status,
    ).toBe(200);
    expect(
      (await outsiderFetch(get(`/api/v1/organization/${org.id}/communicationLogs`))).status,
    ).toBe(403);
    expect(
      (
        await viewerFetch(
          get(`/api/v1/communicationLog/readLens?ownerModel=Organization&organizationId=${org.id}`),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await adminFetch(
          get(
            `/api/v1/communicationLog/readLens?ownerModel=OrganizationUser&organizationId=${org.id}&userId=${memberUser.id}`,
          ),
        )
      ).status,
    ).toBe(403);
  });

  it('filters by channel, template, and component, and scopes readLens sources to the owner cascade', async () => {
    const { entity: defaultTemplate } = await createEmailTemplate({
      ownerModel: 'default',
      name: 'Platform Welcome',
      slug: 'outbox-default-tpl',
    });
    const { entity: orgTemplate } = await createEmailTemplate(
      { ownerModel: 'Organization', name: 'Org Announcement', slug: 'outbox-org-tpl' },
      { organization: org },
    );
    const { entity: memberTemplate } = await createEmailTemplate({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      name: 'Member Note',
      slug: 'outbox-member-tpl',
    });
    const { entity: orgComponent } = await createEmailComponent(
      { ownerModel: 'Organization', slug: 'outbox-org-header' },
      { organization: org },
    );
    const { entity: memberComponent } = await createEmailComponent({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      slug: 'outbox-member-sig',
    });

    const { entity: matchingLog } = await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.Organization,
      organizationId: org.id,
      channel: CommunicationChannel.email,
      status: CommunicationStatus.sent,
      emailTemplateId: orgTemplate.id,
      address: 'matched@example.com',
      evaluatedMjml: '<mjml>secret-body-token</mjml>',
    });
    await createCommunicationComponentVersion({
      communicationLogId: matchingLog.id,
      slug: orgComponent.slug,
      emailComponentId: orgComponent.id,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.Organization,
      organizationId: org.id,
      channel: CommunicationChannel.sms,
      status: CommunicationStatus.sent,
      address: '+15550001111',
    });

    const memberFetch = fetchAs(memberUser, [memberOrgUser], [memberSpaceUser]);

    const smsOnly = await memberFetch(
      get(`/api/v1/organization/${org.id}/communicationLogs?searchFields[channel][equals]=sms`),
    );
    expect(
      (await parseSuccessBody<{ address: string }[]>(smsOnly)).data.map(({ address }) => address),
    ).toEqual(['+15550001111']);

    const byTemplate = await memberFetch(
      get(
        `/api/v1/organization/${org.id}/communicationLogs?searchFields[emailTemplate][slug][equals]=${orgTemplate.slug}`,
      ),
    );
    expect(
      (await parseSuccessBody<{ address: string }[]>(byTemplate)).data.map(
        ({ address }) => address,
      ),
    ).toEqual(['matched@example.com']);

    const byComponent = await memberFetch(
      get(
        `/api/v1/organization/${org.id}/communicationLogs?searchFields[componentVersions][some][emailComponent][slug][equals]=${orgComponent.slug}`,
      ),
    );
    expect(
      (await parseSuccessBody<{ address: string }[]>(byComponent)).data.map(
        ({ address }) => address,
      ),
    ).toEqual(['matched@example.com']);

    const secretSearch = await memberFetch(
      get(`/api/v1/organization/${org.id}/communicationLogs?search=secret-body-token`),
    );
    expect((await parseSuccessBody<unknown[]>(secretSearch)).data).toEqual([]);

    const orgLensRes = await memberFetch(
      get(`/api/v1/communicationLog/readLens?ownerModel=Organization&organizationId=${org.id}`),
    );
    expect(orgLensRes.status).toBe(200);
    const { data: orgLens } = await parseSuccessBody<LensBody>(orgLensRes);
    const orgTemplateSlugs = optionsOf(orgLens, 'EmailTemplate').map(({ value }) => value);
    const orgComponentSlugs = optionsOf(orgLens, 'EmailComponent').map(({ value }) => value);
    expect(orgTemplateSlugs).toContain(defaultTemplate.slug);
    expect(orgTemplateSlugs).toContain(orgTemplate.slug);
    expect(orgTemplateSlugs).not.toContain(memberTemplate.slug);
    expect(orgComponentSlugs).toContain(orgComponent.slug);
    expect(orgComponentSlugs).not.toContain(memberComponent.slug);

    const memberLensRes = await memberFetch(
      get(
        `/api/v1/communicationLog/readLens?ownerModel=OrganizationUser&organizationId=${org.id}&userId=${memberUser.id}`,
      ),
    );
    expect(memberLensRes.status).toBe(200);
    const { data: memberLens } = await parseSuccessBody<LensBody>(memberLensRes);
    const memberTemplateSlugs = optionsOf(memberLens, 'EmailTemplate').map(({ value }) => value);
    const memberComponentSlugs = optionsOf(memberLens, 'EmailComponent').map(({ value }) => value);
    expect(memberTemplateSlugs).toContain(defaultTemplate.slug);
    expect(memberTemplateSlugs).toContain(memberTemplate.slug);
    expect(memberTemplateSlugs).not.toContain(orgTemplate.slug);
    expect(memberComponentSlugs).toContain(memberComponent.slug);
    expect(memberComponentSlugs).not.toContain(orgComponent.slug);
  });

  it('never leaks private User-tier or OrganizationUser-tier sourceValues to org/space owners on member readLens', async () => {
    const { entity: privateUserTemplate } = await createEmailTemplate({
      ownerModel: 'User',
      userId: memberUser.id,
      name: 'Private Personal Template',
      slug: 'private-user-lens-tpl',
    });
    const { entity: privateUserComponent } = await createEmailComponent({
      ownerModel: 'User',
      userId: memberUser.id,
      slug: 'private-user-lens-comp',
    });
    const { entity: orgUserTemplate } = await createEmailTemplate({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      name: 'Member Org Template',
      slug: 'ou-lens-tpl',
    });
    const { entity: spaceUserTemplate } = await createEmailTemplate({
      ownerModel: 'SpaceUser',
      organizationId: org.id,
      spaceId: space.id,
      userId: memberUser.id,
      name: 'Member Space Template',
      slug: 'su-lens-tpl',
    });

    const spaceOwnerOrgSetup = await createOrganizationUser(
      { role: 'member' },
      { organization: org },
    );
    const spaceOwnerSpaceSetup = await createSpaceUser(
      { role: 'owner' },
      {
        organization: org,
        space,
        user: spaceOwnerOrgSetup.context.user,
        organizationUser: spaceOwnerOrgSetup.entity,
      },
    );

    const orgOwnerFetch = fetchAs(ownerUser, [ownerOrgUser]);
    const orgOwnerLensRes = await orgOwnerFetch(
      get(
        `/api/v1/communicationLog/readLens?ownerModel=OrganizationUser&organizationId=${org.id}&userId=${memberUser.id}`,
      ),
    );
    expect(orgOwnerLensRes.status).toBe(200);
    const { data: orgOwnerLens } = await parseSuccessBody<LensBody>(orgOwnerLensRes);
    const orgOwnerTplSlugs = optionsOf(orgOwnerLens, 'EmailTemplate').map(({ value }) => value);
    const orgOwnerCompSlugs = optionsOf(orgOwnerLens, 'EmailComponent').map(({ value }) => value);
    expect(orgOwnerTplSlugs).toContain(orgUserTemplate.slug);
    expect(orgOwnerTplSlugs).not.toContain(privateUserTemplate.slug);
    expect(orgOwnerCompSlugs).not.toContain(privateUserComponent.slug);

    const spaceOwnerFetch = fetchAs(
      spaceOwnerOrgSetup.context.user,
      [spaceOwnerOrgSetup.entity],
      [spaceOwnerSpaceSetup.entity],
    );
    const spaceOwnerLensRes = await spaceOwnerFetch(
      get(
        `/api/v1/communicationLog/readLens?ownerModel=SpaceUser&organizationId=${org.id}&spaceId=${space.id}&userId=${memberUser.id}`,
      ),
    );
    expect(spaceOwnerLensRes.status).toBe(200);
    const { data: spaceOwnerLens } = await parseSuccessBody<LensBody>(spaceOwnerLensRes);
    const spaceOwnerTplSlugs = optionsOf(spaceOwnerLens, 'EmailTemplate').map(({ value }) => value);
    expect(spaceOwnerTplSlugs).toContain(spaceUserTemplate.slug);
    expect(spaceOwnerTplSlugs).not.toContain(orgUserTemplate.slug);
    expect(spaceOwnerTplSlugs).not.toContain(privateUserTemplate.slug);
  });
});
