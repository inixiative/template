import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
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
  createOrganizationUser,
  createSpaceUser,
  createToken,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { adminEmailComponentRouter, emailComponentRouter } from '#/modules/emailComponent';
import { emailTemplateRouter } from '#/modules/emailTemplate';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { spaceRouter } from '#/modules/space';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

const unsubText = '<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>';
const wrapTemplate = (content: string) =>
  `<mjml><mj-head><mj-preview>Inbox preview line</mj-preview></mj-head><mj-body><mj-section><mj-column>${content}</mj-column></mj-section></mj-body></mjml>`;

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/emailTemplate', emailTemplateRouter);
    app.route('/api/v1/emailComponent', emailComponentRouter);
    app.route('/api/admin/emailComponent', adminEmailComponentRouter);
  },
];

describe('emailComponent routes, nested components, hydrated reads, and delete impact', () => {
  let adminFetch: ReturnType<typeof createTestApp>['fetch'];
  let spaceAdminFetch: ReturnType<typeof createTestApp>['fetch'];
  let superadminFetch: ReturnType<typeof createTestApp>['fetch'];
  let outsiderFetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let orgUser: OrganizationUser;
  let space: Space;
  let spaceUser: SpaceUser;
  let orgAdmin: User;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = entity;
    orgAdmin = context.user;
    org = context.organization;

    const spaceSetup = await createSpaceUser({ role: 'admin' }, { organization: org });
    spaceUser = spaceSetup.entity;
    space = spaceSetup.context.space;

    const harness = createTestApp({ mockUser: orgAdmin, mockOrganizationUsers: [orgUser], mount });
    adminFetch = harness.fetch;
    testDb = harness.db;

    spaceAdminFetch = createTestApp({
      mockUser: spaceSetup.context.user,
      mockSpaceUsers: [spaceUser],
      mount,
    }).fetch;

    const superadmin = (await createUser({ platformRole: 'superadmin' })).entity;
    superadminFetch = createTestApp({ mockUser: superadmin, mount }).fetch;
    outsiderFetch = createTestApp({ mockUser: (await createUser()).entity, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  const slug = (prefix = 'cmp') => `${prefix}-${nextFactorySequenceNumber()}`;
  const orgCmpPath = () => `/api/v1/organization/${org.id}/emailComponents`;
  const spaceCmpPath = () => `/api/v1/space/${space.id}/emailComponents`;

  it('creates, reads hydrated, updates with nested components, checks deleteImpact, deletes (204), and revives in place', async () => {
    const outerSlug = slug('header');
    const innerSlug = slug('logo');

    const created = await adminFetch(
      post(orgCmpPath(), {
        slug: outerSlug,
        mjml: `<mj-text>Header</mj-text>{{#component:${innerSlug}}}<mj-text>Logo v1</mj-text>{{/component:${innerSlug}}}`,
      }),
    );
    expect(created.status).toBe(201);
    const { data: createdRow } = await parseSuccessBody<EmailComponent>(created);
    expect(createdRow.ownerModel).toBe('Organization');
    expect(createdRow.componentSlugs).toEqual([innerSlug]);
    expect(createdRow.mjml).toContain(
      `{{#component:${innerSlug}}}<mj-text>Logo v1</mj-text>{{/component:${innerSlug}}}`,
    );

    // Not-deleted duplicate slug at the same owner is refused with 409.
    expect(
      (await adminFetch(post(orgCmpPath(), { slug: outerSlug, mjml: '<mj-text>Dup</mj-text>' })))
        .status,
    ).toBe(409);

    // Single GET returns hydrated nested body while stored DB row stays decomposed.
    const stored = await testDb.emailComponent.findUniqueOrThrow({ where: { id: createdRow.id } });
    expect(stored.mjml).toBe(
      `<mj-text>Header</mj-text>{{#component:${innerSlug}}}{{/component:${innerSlug}}}`,
    );
    const readRes = await adminFetch(get(`/api/v1/emailComponent/${createdRow.id}`));
    expect(readRes.status).toBe(200);
    const { data: readRow } = await parseSuccessBody<EmailComponent>(readRes);
    expect(readRow.mjml).toContain(
      `{{#component:${innerSlug}}}<mj-text>Logo v1</mj-text>{{/component:${innerSlug}}}`,
    );

    // PATCH updates both outer and nested inner component inline.
    const patched = await adminFetch(
      patch(`/api/v1/emailComponent/${createdRow.id}`, {
        mjml: `<mj-text>Header v2</mj-text>{{#component:${innerSlug}}}<mj-text>Logo v2</mj-text>{{/component:${innerSlug}}}`,
      }),
    );
    expect(patched.status).toBe(200);
    const { data: patchedRow } = await parseSuccessBody<EmailComponent>(patched);
    expect(patchedRow.mjml).toContain('Logo v2');

    // Delete returns 204; re-creating the slug revives the tombstone in place with the same id.
    expect((await adminFetch(del(`/api/v1/emailComponent/${createdRow.id}`))).status).toBe(204);
    const revived = await adminFetch(
      post(orgCmpPath(), { slug: outerSlug, mjml: '<mj-text>Revived</mj-text>' }),
    );
    expect(revived.status).toBe(201);
    const { data: revivedRow } = await parseSuccessBody<EmailComponent>(revived);
    expect(revivedRow.id).toBe(createdRow.id);
  });

  it('hydrates inherited Org template in Space scope with Space footer override, validates Space edits, and reports pre-delete impact', async () => {
    const footerSlug = slug('footer');
    const tplSlug = slug('welcome');

    // Org creates template with inline footer.
    const createdTpl = await adminFetch(
      post(`/api/v1/organization/${org.id}/emailTemplates`, {
        slug: tplSlug,
        name: 'Welcome',
        subject: 'Hello',
        mjml: wrapTemplate(
          `<mj-text>Hi ${tokenGuardedByPresenceCheck('recipient.name', 'there')}</mj-text>{{#component:${footerSlug}}}<mj-text>Org Footer</mj-text>${unsubText}{{/component:${footerSlug}}}`,
        ),
        inheritToSpaces: true,
      }),
    );
    expect(createdTpl.status).toBe(201);
    const { data: orgTpl } = await parseSuccessBody<EmailTemplate>(createdTpl);
    expect(orgTpl.mjml).toContain('Org Footer');

    // Saving a Space template that keeps Org's hydrated footer untouched does not create a Space component copy.
    const untouchedSpaceTplRes = await spaceAdminFetch(
      post(`/api/v1/space/${space.id}/emailTemplates`, {
        slug: slug('space-inherits-footer'),
        name: 'Space Inherits Footer',
        subject: 'Space Hello',
        mjml: wrapTemplate(
          `<mj-text>Space Body</mj-text>{{#component:${footerSlug}}}<mj-text>Org Footer</mj-text>${unsubText}{{/component:${footerSlug}}}`,
        ),
      }),
    );
    expect(untouchedSpaceTplRes.status).toBe(201);
    expect(
      await testDb.emailComponent.count({
        where: { slug: footerSlug, ownerModel: 'Space', spaceId: space.id },
      }),
    ).toBe(0);

    // Space overrides footer cleanly.
    const spaceFooterRes = await spaceAdminFetch(
      post(spaceCmpPath(), {
        slug: footerSlug,
        mjml: `<mj-text>Space Footer</mj-text>${unsubText}`,
      }),
    );
    expect(spaceFooterRes.status).toBe(201);
    const { data: spaceFooter } = await parseSuccessBody<EmailComponent>(spaceFooterRes);

    // Space listing its emailTemplates sees the inherited Org template hydrated with Space's footer.
    const spaceListRes = await spaceAdminFetch(get(`/api/v1/space/${space.id}/emailTemplates`));
    expect(spaceListRes.status).toBe(200);
    const { data: spaceRows } = await parseSuccessBody<EmailTemplate[]>(spaceListRes);
    const inheritedRow = spaceRows.find((row) => row.slug === tplSlug);
    expect(inheritedRow?.ownerModel).toBe('Organization');
    expect(inheritedRow?.mjml).toContain('Space Footer');
    expect(inheritedRow?.mjml).not.toContain('Org Footer');

    // Space trying to remove unsubscribe from its footer override is refused (422) because it breaks
    // the inherited Org template in Space scope.
    expect(
      (
        await spaceAdminFetch(
          patch(`/api/v1/emailComponent/${spaceFooter.id}`, {
            mjml: '<mj-text>Space Footer without unsub</mj-text>',
          }),
        )
      ).status,
    ).toBe(422);

    // Pre-delete impact on Space's footer sees 2 fallback templates (Org's inherited template + Space's template, both falling back cleanly to Org footer).
    const spaceImpactRes = await spaceAdminFetch(
      get(`/api/v1/emailComponent/${spaceFooter.id}/deleteImpact`),
    );
    expect(spaceImpactRes.status).toBe(200);
    expect((await parseSuccessBody(spaceImpactRes)).data).toEqual({
      fallbackTemplateCount: 2,
      degradedTemplateCount: 0,
    });

    // Template deleteImpact reports downstream overrides via cascade (0 before Space override, 1 after).
    const beforeImpact = await adminFetch(get(`/api/v1/emailTemplate/${orgTpl.id}/deleteImpact`));
    expect(beforeImpact.status).toBe(200);
    expect((await parseSuccessBody(beforeImpact)).data).toEqual({ overrideTemplateCount: 0 });

    await spaceAdminFetch(
      post(`/api/v1/space/${space.id}/emailTemplates`, {
        slug: tplSlug,
        name: 'Space Welcome',
        subject: 'Space Hello',
        mjml: wrapTemplate(
          `<mj-text>Space Hi</mj-text>{{#component:${footerSlug}}}{{/component:${footerSlug}}}`,
        ),
      }),
    );
    const afterImpact = await adminFetch(get(`/api/v1/emailTemplate/${orgTpl.id}/deleteImpact`));
    expect(afterImpact.status).toBe(200);
    expect((await parseSuccessBody(afterImpact)).data).toEqual({ overrideTemplateCount: 1 });
  });

  it('refuses nested component writes when caller only holds manage on the outer component', async () => {
    const outer = (
      await createEmailComponent(
        {
          slug: slug('outer-only'),
          mjml: '<mj-text>Outer</mj-text>',
          ownerModel: 'Organization',
        },
        { organization: org },
      )
    ).entity;
    const innerSlug = slug('protected-inner');

    const { entity: grantee } = await createUser();
    const { entity: token } = await createToken(
      { ownerModel: 'Organization' },
      { organization: org },
    );
    const entitlement = await testDb.entitlement.create({
      data: {
        resource: 'EmailComponent',
        sourceModel: 'EmailComponent',
        sourceId: outer.id,
        sourceEmailComponentId: outer.id,
        targetModel: 'Token',
        targetId: token.id,
        targetTokenId: token.id,
        actions: ['manage'],
      },
    });
    const scopedFetch = createTestApp({
      mockUser: grantee,
      mockToken: {
        ...token,
        targetEntitlements: [entitlement],
        user: null,
        organization: null,
        organizationUser: null,
        space: null,
        spaceUser: null,
        integration: null,
      },
      mount,
    }).fetch;

    // Editing outer alone succeeds.
    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, { mjml: '<mj-text>Ok</mj-text>' }),
        )
      ).status,
    ).toBe(200);

    // Embedding a new nested component body requires EmailComponent create/manage and is refused (403).
    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, {
            mjml: `<mj-text>Outer</mj-text>{{#component:${innerSlug}}}<mj-text>Sneaky</mj-text>{{/component:${innerSlug}}}`,
          }),
        )
      ).status,
    ).toBe(403);
    expect(await testDb.emailComponent.count({ where: { slug: innerSlug } })).toBe(0);

    // A slug-scoped create rule sees the nested component's slug and locale: matching prefix passes, others still 403.
    const campaignSlug = slug('campaign-hero');
    await testDb.organization.update({
      where: { id: org.id },
      data: {
        tenantPermissionRules: {
          'db:EmailComponent': {
            create: { rule: { field: 'slug', operator: 'startsWith', value: 'campaign-' } },
          },
        },
      },
    });
    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, {
            mjml: `<mj-text>Outer</mj-text>{{#component:${campaignSlug}}}<mj-text>Hero</mj-text>{{/component:${campaignSlug}}}`,
          }),
        )
      ).status,
    ).toBe(200);
    const createdCampaign = await testDb.emailComponent.findFirstOrThrow({
      where: { slug: campaignSlug },
    });

    // Modifying the now-live campaign component requires manage (403); once soft-deleted, reviving it inline checks create (200).
    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, {
            mjml: `<mj-text>Outer</mj-text>{{#component:${campaignSlug}}}<mj-text>Edited</mj-text>{{/component:${campaignSlug}}}`,
          }),
        )
      ).status,
    ).toBe(403);
    expect((await adminFetch(del(`/api/v1/emailComponent/${createdCampaign.id}`))).status).toBe(
      204,
    );
    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, {
            mjml: `<mj-text>Outer</mj-text>{{#component:${campaignSlug}}}<mj-text>Revived</mj-text>{{/component:${campaignSlug}}}`,
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await testDb.emailComponent.findFirstOrThrow({ where: { slug: campaignSlug } })).id,
    ).toBe(createdCampaign.id);

    expect(
      (
        await scopedFetch(
          patch(`/api/v1/emailComponent/${outer.id}`, {
            mjml: `<mj-text>Outer</mj-text>{{#component:${innerSlug}}}<mj-text>Still blocked</mj-text>{{/component:${innerSlug}}}`,
          }),
        )
      ).status,
    ).toBe(403);
  });

  it('supports /me, /api/admin/emailComponent, and submodelPermission tenantPermissionRules on readMany', async () => {
    const defSlug = slug('def-banner');
    const adminCreate = await superadminFetch(
      post('/api/admin/emailComponent', {
        slug: defSlug,
        mjml: '<mj-text>Default Banner</mj-text>',
        ownerModel: 'default',
      }),
    );
    expect(adminCreate.status).toBe(201);

    const adminList = await superadminFetch(
      get('/api/admin/emailComponent?searchFields[ownerModel][equals]=default'),
    );
    expect(adminList.status).toBe(200);
    const { data: defRows } = await parseSuccessBody<EmailComponent[]>(adminList);
    expect(defRows.some((row) => row.slug === defSlug && row.ownerModel === 'default')).toBe(true);

    // /me create + list includes own + inherited default.
    const meSlug = slug('me-sig');
    expect(
      (
        await adminFetch(
          post('/api/v1/me/emailComponents', {
            slug: meSlug,
            mjml: '<mj-text>My signature</mj-text>',
          }),
        )
      ).status,
    ).toBe(201);
    const meList = await adminFetch(get('/api/v1/me/emailComponents'));
    expect(meList.status).toBe(200);
    const { data: meRows } = await parseSuccessBody<EmailComponent[]>(meList);
    expect(meRows.some((row) => row.slug === meSlug && row.ownerModel === 'User')).toBe(true);
    expect(meRows.some((row) => row.slug === defSlug && row.ownerModel === 'default')).toBe(true);

    // submodelPermission: 'read' honors tenantPermissionRules on db:EmailComponent.
    expect((await outsiderFetch(get(orgCmpPath()))).status).toBe(403);
    await testDb.organization.update({
      where: { id: org.id },
      data: { tenantPermissionRules: { 'db:EmailComponent': { read: true } } },
    });
    expect((await outsiderFetch(get(orgCmpPath()))).status).toBe(200);
  });

  it('keeps Space component list readable when a cross-tier cycle forms between Org and Space', async () => {
    const bannerSlug = slug('banner');
    const ctaSlug = slug('cta');

    // Org creates banner; Space creates cta embedding Org's banner.
    expect(
      (
        await adminFetch(
          post(orgCmpPath(), { slug: bannerSlug, mjml: '<mj-text>Banner</mj-text>' }),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await spaceAdminFetch(
          post(spaceCmpPath(), {
            slug: ctaSlug,
            mjml: `<mj-text>Space CTA</mj-text>{{#component:${bannerSlug}}}{{/component:${bannerSlug}}}`,
          }),
        )
      ).status,
    ).toBe(201);

    // Org later adds its own cta and updates banner to embed cta -> valid at Org scope, cyclic at Space scope.
    expect(
      (await adminFetch(post(orgCmpPath(), { slug: ctaSlug, mjml: '<mj-text>Org CTA</mj-text>' })))
        .status,
    ).toBe(201);
    const orgBanner = await testDb.emailComponent.findFirstOrThrow({
      where: { slug: bannerSlug, ownerModel: 'Organization', organizationId: org.id },
    });
    expect(
      (
        await adminFetch(
          patch(`/api/v1/emailComponent/${orgBanner.id}`, {
            mjml: `<mj-text>Banner</mj-text>{{#component:${ctaSlug}}}{{/component:${ctaSlug}}}`,
          }),
        )
      ).status,
    ).toBe(200);

    // Space list remains 200 so the author can open and repair the cyclic override.
    const spaceList = await spaceAdminFetch(get(spaceCmpPath()));
    expect(spaceList.status).toBe(200);
    const { data: rows } = await parseSuccessBody<EmailComponent[]>(spaceList);
    expect(rows.some((row) => row.slug === ctaSlug)).toBe(true);
    expect(rows.some((row) => row.slug === bannerSlug)).toBe(true);
  });
});
