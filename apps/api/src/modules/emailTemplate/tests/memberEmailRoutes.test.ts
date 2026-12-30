import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  EmailComponent,
  EmailTemplate,
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createEmailComponent,
  createEmailTemplate,
  createOrganizationUser,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { organizationUserRouter } from '#/modules/organizationUser';
import { spaceUserRouter } from '#/modules/spaceUser';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, post } from '#tests/utils/request';

const CLEAN_TEMPLATE = `<mjml><mj-head><mj-preview>Hello</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hi ${tokenGuardedByPresenceCheck('recipient.name', 'there')}</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>`;
const CLEAN_COMPONENT =
  '<mj-section><mj-column><mj-text>Signature</mj-text></mj-column></mj-section>';

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/organizationUser', organizationUserRouter);
    app.route('/api/v1/spaceUser', spaceUserRouter);
  },
];

describe('member-scoped email template and component routes', () => {
  let org: Organization;
  let space: Space;
  let memberUser: User;
  let memberOrgUser: OrganizationUser;
  let memberSpaceUser: SpaceUser;
  let adminUser: User;
  let adminOrgUser: OrganizationUser;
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

  const slug = (prefix: string) => `${prefix}-${nextFactorySequenceNumber()}`;

  beforeEach(async () => {
    const memberSetup = await createSpaceUser({ role: 'member' });
    memberSpaceUser = memberSetup.entity;
    memberOrgUser = memberSetup.context.organizationUser;
    memberUser = memberSetup.context.user;
    org = memberSetup.context.organization;
    space = memberSetup.context.space;

    const adminSetup = await createOrganizationUser({ role: 'admin' }, { organization: org });
    adminOrgUser = adminSetup.entity;
    adminUser = adminSetup.context.user;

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

  it('enforces two-chain isolation on organizationUser and spaceUser template and component lists', async () => {
    const orgSlug = slug('org-only');
    const spaceSlug = slug('space-only');
    const userSlug = slug('user-chain');
    const orgUserSlug = slug('org-user-chain');
    const spaceUserSlug = slug('space-user-chain');

    await createEmailTemplate(
      { ownerModel: 'Organization', slug: orgSlug, mjml: CLEAN_TEMPLATE },
      { organization: org },
    );
    await createEmailTemplate(
      { ownerModel: 'Space', slug: spaceSlug, mjml: CLEAN_TEMPLATE },
      { organization: org, space },
    );
    await createEmailTemplate({
      ownerModel: 'User',
      userId: memberUser.id,
      slug: userSlug,
      mjml: CLEAN_TEMPLATE,
    });
    await createEmailTemplate({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      slug: orgUserSlug,
      mjml: CLEAN_TEMPLATE,
    });
    await createEmailTemplate({
      ownerModel: 'SpaceUser',
      organizationId: org.id,
      spaceId: space.id,
      userId: memberUser.id,
      slug: spaceUserSlug,
      mjml: CLEAN_TEMPLATE,
    });

    await createEmailComponent(
      { ownerModel: 'Organization', slug: orgSlug, mjml: CLEAN_COMPONENT },
      { organization: org },
    );
    await createEmailComponent({
      ownerModel: 'User',
      userId: memberUser.id,
      slug: userSlug,
      mjml: CLEAN_COMPONENT,
    });
    await createEmailComponent({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      slug: orgUserSlug,
      mjml: CLEAN_COMPONENT,
    });
    await createEmailComponent({
      ownerModel: 'SpaceUser',
      organizationId: org.id,
      spaceId: space.id,
      userId: memberUser.id,
      slug: spaceUserSlug,
      mjml: CLEAN_COMPONENT,
    });

    const memberFetch = fetchAs(memberUser, [memberOrgUser], [memberSpaceUser]);

    const ouTemplates = (
      await parseSuccessBody<EmailTemplate[]>(
        await memberFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`)),
      )
    ).data.map((row) => row.slug);
    expect(ouTemplates).toContain(userSlug);
    expect(ouTemplates).toContain(orgUserSlug);
    expect(ouTemplates).not.toContain(orgSlug);
    expect(ouTemplates).not.toContain(spaceSlug);
    expect(ouTemplates).not.toContain(spaceUserSlug);

    const suTemplates = (
      await parseSuccessBody<EmailTemplate[]>(
        await memberFetch(get(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplates`)),
      )
    ).data.map((row) => row.slug);
    expect(suTemplates).toContain(userSlug);
    expect(suTemplates).toContain(orgUserSlug);
    expect(suTemplates).toContain(spaceUserSlug);
    expect(suTemplates).not.toContain(orgSlug);
    expect(suTemplates).not.toContain(spaceSlug);

    const suComponents = (
      await parseSuccessBody<EmailComponent[]>(
        await memberFetch(get(`/api/v1/spaceUser/${memberSpaceUser.id}/emailComponents`)),
      )
    ).data.map((row) => row.slug);
    expect(suComponents).toContain(userSlug);
    expect(suComponents).toContain(orgUserSlug);
    expect(suComponents).toContain(spaceUserSlug);
    expect(suComponents).not.toContain(orgSlug);
  });

  it('supports create, preview, readLens, and component create for member+ and denies viewers, admins, and outsiders', async () => {
    const memberFetch = fetchAs(memberUser, [memberOrgUser], [memberSpaceUser]);
    const viewerFetch = fetchAs(viewerUser, [viewerOrgUser], [viewerSpaceUser]);
    const adminFetch = fetchAs(adminUser, [adminOrgUser]);
    const outsiderFetch = fetchAs(outsiderUser);

    const ouSlug = slug('ou-tpl');
    const ouCreated = await memberFetch(
      post(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`, {
        slug: ouSlug,
        name: 'OU Welcome',
        subject: 'Hi',
        mjml: CLEAN_TEMPLATE,
      }),
    );
    expect(ouCreated.status).toBe(201);
    const { data: createdOu } = await parseSuccessBody<EmailTemplate>(ouCreated);
    expect([createdOu.ownerModel, createdOu.organizationId, createdOu.userId]).toEqual([
      'OrganizationUser',
      org.id,
      memberUser.id,
    ]);

    expect(
      (
        await memberFetch(
          post(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`, {
            slug: ouSlug,
            name: 'Duplicate',
            subject: 'Hi',
            mjml: CLEAN_TEMPLATE,
          }),
        )
      ).status,
    ).toBe(409);

    const suSlug = slug('su-tpl');
    const suCreated = await memberFetch(
      post(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplates`, {
        slug: suSlug,
        name: 'SU Welcome',
        subject: 'Hi',
        mjml: CLEAN_TEMPLATE,
      }),
    );
    expect(suCreated.status).toBe(201);
    const { data: createdSu } = await parseSuccessBody<EmailTemplate>(suCreated);
    expect([
      createdSu.ownerModel,
      createdSu.organizationId,
      createdSu.spaceId,
      createdSu.userId,
    ]).toEqual(['SpaceUser', org.id, space.id, memberUser.id]);

    expect(
      (
        await memberFetch(
          post(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates/preview`, {
            mjml: CLEAN_TEMPLATE,
            subject: 'Hi',
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await memberFetch(
          post(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplates/preview`, {
            mjml: CLEAN_TEMPLATE,
            subject: 'Hi',
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await memberFetch(
          get(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplate/readLens?slug=${ouSlug}`),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await memberFetch(
          get(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplate/readLens?slug=${suSlug}`),
        )
      ).status,
    ).toBe(200);

    const compSlug = slug('su-comp');
    expect(
      (
        await memberFetch(
          post(`/api/v1/organizationUser/${memberOrgUser.id}/emailComponents`, {
            slug: slug('ou-comp'),
            mjml: CLEAN_COMPONENT,
          }),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await memberFetch(
          post(`/api/v1/spaceUser/${memberSpaceUser.id}/emailComponents`, {
            slug: compSlug,
            mjml: CLEAN_COMPONENT,
          }),
        )
      ).status,
    ).toBe(201);

    expect(
      (await viewerFetch(get(`/api/v1/organizationUser/${viewerOrgUser.id}/emailTemplates`)))
        .status,
    ).toBe(200);
    expect(
      (
        await viewerFetch(
          post(`/api/v1/organizationUser/${viewerOrgUser.id}/emailTemplates`, {
            slug: slug('viewer-nope'),
            name: 'Viewer Nope',
            subject: 'Hi',
            mjml: CLEAN_TEMPLATE,
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await viewerFetch(
          post(`/api/v1/spaceUser/${viewerSpaceUser.id}/emailComponents`, {
            slug: slug('viewer-comp-nope'),
            mjml: CLEAN_COMPONENT,
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (await adminFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`))).status,
    ).toBe(403);
    expect(
      (
        await adminFetch(
          post(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`, {
            slug: slug('admin-nope'),
            name: 'Admin Nope',
            subject: 'Hi',
            mjml: CLEAN_TEMPLATE,
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (await outsiderFetch(get(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplates`))).status,
    ).toBe(403);
  });

  it('never leaks private User-tier or OrganizationUser-tier rows to org/space owners listing a member cascade', async () => {
    const privateUserSlug = slug('private-user');
    const orgUserSlug = slug('member-ou');
    const spaceUserSlug = slug('member-su');

    await createEmailTemplate({
      ownerModel: 'User',
      userId: memberUser.id,
      slug: privateUserSlug,
      mjml: CLEAN_TEMPLATE,
    });
    await createEmailTemplate({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      slug: orgUserSlug,
      mjml: CLEAN_TEMPLATE,
    });
    await createEmailTemplate({
      ownerModel: 'SpaceUser',
      organizationId: org.id,
      spaceId: space.id,
      userId: memberUser.id,
      slug: spaceUserSlug,
      mjml: CLEAN_TEMPLATE,
    });
    await createEmailComponent({
      ownerModel: 'User',
      userId: memberUser.id,
      slug: privateUserSlug,
      mjml: CLEAN_COMPONENT,
    });
    await createEmailComponent({
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: memberUser.id,
      slug: orgUserSlug,
      mjml: CLEAN_COMPONENT,
    });

    const orgOwnerSetup = await createOrganizationUser({ role: 'owner' }, { organization: org });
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

    const orgOwnerFetch = fetchAs(orgOwnerSetup.context.user, [orgOwnerSetup.entity]);
    const orgOwnerOuTemplates = (
      await parseSuccessBody<EmailTemplate[]>(
        await orgOwnerFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/emailTemplates`)),
      )
    ).data.map((row) => row.slug);
    expect(orgOwnerOuTemplates).toContain(orgUserSlug);
    expect(orgOwnerOuTemplates).not.toContain(privateUserSlug);

    const orgOwnerOuComponents = (
      await parseSuccessBody<EmailComponent[]>(
        await orgOwnerFetch(get(`/api/v1/organizationUser/${memberOrgUser.id}/emailComponents`)),
      )
    ).data.map((row) => row.slug);
    expect(orgOwnerOuComponents).toContain(orgUserSlug);
    expect(orgOwnerOuComponents).not.toContain(privateUserSlug);

    const spaceOwnerFetch = fetchAs(
      spaceOwnerOrgSetup.context.user,
      [spaceOwnerOrgSetup.entity],
      [spaceOwnerSpaceSetup.entity],
    );
    const spaceOwnerSuTemplates = (
      await parseSuccessBody<EmailTemplate[]>(
        await spaceOwnerFetch(get(`/api/v1/spaceUser/${memberSpaceUser.id}/emailTemplates`)),
      )
    ).data.map((row) => row.slug);
    expect(spaceOwnerSuTemplates).toContain(spaceUserSlug);
    expect(spaceOwnerSuTemplates).not.toContain(orgUserSlug);
    expect(spaceOwnerSuTemplates).not.toContain(privateUserSlug);
  });
});
