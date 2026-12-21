import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  EmailTemplate,
  Organization,
  OrganizationUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createEmailTemplate,
  createOrganizationUser,
  createToken,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { emailTemplateRouter } from '#/modules/emailTemplate';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

const body = (content: string) =>
  `<mjml><mj-head><mj-preview>Your week &amp; more</mj-preview></mj-head><mj-body><mj-section><mj-column>${content}<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>`;

const CLEAN = body(
  `<mj-text>Hello ${tokenGuardedByPresenceCheck('recipient.name', 'there')}</mj-text>`,
);
const LINKLESS = body('<mj-button>Go</mj-button>');

type Finding = {
  code: string;
  severity: string;
  ranges?: { from: number; to: number }[];
  target?: string;
};
type LibraryRow = EmailTemplate & { ownership: 'own' | 'inherited' };

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/emailTemplate', emailTemplateRouter);
  },
];

describe('email template routes at an owner', () => {
  let adminFetch: ReturnType<typeof createTestApp>['fetch'];
  let outsiderFetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let orgUser: OrganizationUser;
  let admin: User;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = entity;
    admin = context.user;
    org = context.organization;
    const harness = createTestApp({ mockUser: admin, mockOrganizationUsers: [orgUser], mount });
    adminFetch = harness.fetch;
    testDb = harness.db;
    outsiderFetch = createTestApp({ mockUser: (await createUser()).entity, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  const orgPath = (rest = '') => `/api/v1/organization/${org.id}/emailTemplates${rest}`;
  const slug = () => `welcome-${nextFactorySequenceNumber()}`;

  it('preview locates each finding on the draft that was sent', async () => {
    const { data } = await parseSuccessBody<{ findings: Finding[] }>(
      await adminFetch(post(orgPath('/preview'), { mjml: LINKLESS, subject: 'Hi' })),
    );

    const button = data.findings.find((finding) => finding.code === 'button.href.missing');
    expect(button?.ranges?.map((range) => LINKLESS.slice(range.from, range.to))).toEqual([
      '<mj-button>',
    ]);
  });

  it('preview locates a field used only in the subject on the subject', async () => {
    const { data } = await parseSuccessBody<{ findings: Finding[] }>(
      await adminFetch(
        post(orgPath('/preview'), { mjml: CLEAN, subject: 'Hi {{recipient.notAColumn}}' }),
      ),
    );
    const unresolved = data.findings.find((finding) => finding.code === 'token.unresolved');
    expect(unresolved?.target).toBe('subject');
  });

  it('preview renders the draft with its inbox line and its findings', async () => {
    const { data } = await parseSuccessBody<{
      subject: string;
      previewText: string;
      html: string;
      summary: { errors: number; warnings: number };
    }>(
      await adminFetch(
        post(orgPath('/preview'), { mjml: CLEAN, subject: 'Hi {{recipient.email}}' }),
      ),
    );

    expect(data.subject).toBe('Hi recipient@example.com');
    expect(data.previewText).toBe('Your week & more');
    expect(data.html).toContain('Hello Sample Recipient');
    expect(data.summary).toEqual({ errors: 0, warnings: 0 });
  });

  it('creates an organization email, refuses a second one at the slug, and refuses a draft that fails preflight', async () => {
    const welcome = slug();
    const created = await adminFetch(
      post(orgPath(), { slug: welcome, name: 'Welcome', subject: 'Hi', mjml: CLEAN }),
    );
    expect(created.status).toBe(201);
    const { data } = await parseSuccessBody<EmailTemplate>(created);
    expect([data.ownerModel, data.organizationId]).toEqual(['Organization', org.id]);

    const again = await adminFetch(
      post(orgPath(), { slug: welcome, name: 'Welcome', subject: 'Hi', mjml: CLEAN }),
    );
    expect(again.status).toBe(409);

    const failing = await adminFetch(
      post(orgPath(), { slug: slug(), name: 'Broken', subject: 'Hi', mjml: LINKLESS }),
    );
    expect(failing.status).toBe(422);
  });

  it('lists its own emails and the defaults it inherits, tagged own or inherited; deleting its row falls back to the default', async () => {
    const shared = slug();
    await createEmailTemplate({ slug: shared, ownerModel: 'default', locale: 'en', mjml: CLEAN });
    const { data: own } = await parseSuccessBody<EmailTemplate>(
      await adminFetch(post(orgPath(), { slug: shared, name: 'Ours', subject: 'Hi', mjml: CLEAN })),
    );

    const ownershipOf = async () => {
      const { data } = await parseSuccessBody<LibraryRow[]>(await adminFetch(get(orgPath())));
      return data
        .filter((row) => row.slug === shared)
        .map((row) => [row.ownerModel, row.ownership])
        .sort();
    };
    expect(await ownershipOf()).toEqual([
      ['Organization', 'own'],
      ['default', 'inherited'],
    ]);

    expect((await adminFetch(del(`/api/v1/emailTemplate/${own.id}`))).status).toBe(204);
    expect(await ownershipOf()).toEqual([['default', 'inherited']]);
  });

  it('updates its own email through the save path, held to preflight', async () => {
    const { data: own } = await parseSuccessBody<EmailTemplate>(
      await adminFetch(post(orgPath(), { slug: slug(), name: 'Ours', subject: 'Hi', mjml: CLEAN })),
    );

    const renamed = await adminFetch(patch(`/api/v1/emailTemplate/${own.id}`, { name: 'Renamed' }));
    expect((await parseSuccessBody<EmailTemplate>(renamed)).data.name).toBe('Renamed');

    const broken = await adminFetch(patch(`/api/v1/emailTemplate/${own.id}`, { mjml: LINKLESS }));
    expect(broken.status).toBe(422);
  });

  it('lets authenticated users read default rows while refusing anonymous reads, default writes, admin reads, and outsider creates', async () => {
    const { entity: platformRow } = await createEmailTemplate({
      slug: slug(),
      ownerModel: 'default',
      locale: 'en',
      mjml: CLEAN,
    });
    const { entity: adminRow } = await createEmailTemplate({
      slug: slug(),
      ownerModel: 'admin',
      locale: 'en',
      mjml: CLEAN,
    });
    const anonymousFetch = createTestApp({ mount }).fetch;

    expect((await anonymousFetch(get(`/api/v1/emailTemplate/${platformRow.id}`))).status).toBe(403);
    expect(
      (await anonymousFetch(get(`/api/v1/emailTemplate/${platformRow.slug}?lookup=slug`))).status,
    ).toBe(403);
    expect((await adminFetch(get(`/api/v1/emailTemplate/${platformRow.id}`))).status).toBe(200);
    expect((await adminFetch(get(`/api/v1/emailTemplate/${adminRow.id}`))).status).toBe(403);
    expect(
      (await adminFetch(patch(`/api/v1/emailTemplate/${platformRow.id}`, { name: 'Mine now' })))
        .status,
    ).toBe(403);
    expect(
      (
        await outsiderFetch(
          post(orgPath(), { slug: slug(), name: 'Theirs', subject: 'Hi', mjml: CLEAN }),
        )
      ).status,
    ).toBe(403);
  });

  it('lets an org admin create and update an existing inline component, and rejects missing unsubscribe on default activity kind with 422', async () => {
    const bannerSlug = slug();
    const created = await adminFetch(
      post(orgPath(), {
        slug: slug(),
        name: 'With Banner',
        subject: 'Hi',
        mjml: body(`{{#component:${bannerSlug}}}<mj-text>A</mj-text>{{/component:${bannerSlug}}}`),
      }),
    );
    expect(created.status).toBe(201);
    const { data: own } = await parseSuccessBody<EmailTemplate>(created);

    const updated = await adminFetch(
      patch(`/api/v1/emailTemplate/${own.id}`, {
        mjml: body(`{{#component:${bannerSlug}}}<mj-text>B</mj-text>{{/component:${bannerSlug}}}`),
      }),
    );
    expect(updated.status).toBe(200);
    const component = await testDb.emailComponent.findFirst({
      where: { slug: bannerSlug, organizationId: org.id },
    });
    expect(component?.mjml).toBe('<mj-text>B</mj-text>');

    const noUnsubscribe = await adminFetch(
      post(orgPath(), {
        slug: slug(),
        name: 'Missing Unsub',
        subject: 'Hi',
        mjml: '<mjml><mj-head><mj-preview>Hi</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hello</mj-text></mj-column></mj-section></mj-body></mjml>',
      }),
    );
    expect(noUnsubscribe.status).toBe(422);
  });

  it('refuses inline component writes when the caller only holds manage on one EmailTemplate', async () => {
    const { entity: template } = await createEmailTemplate(
      {
        slug: slug(),
        ownerModel: 'Organization',
        locale: 'en',
        kind: 'activity',
        subject: 'Hi',
        mjml: CLEAN,
      },
      { organization: org },
    );
    const { entity: grantee } = await createUser();
    const { entity: token } = await createToken(
      { ownerModel: 'Organization' },
      { organization: org },
    );
    const entitlement = await testDb.entitlement.create({
      data: {
        resource: 'EmailTemplate',
        sourceModel: 'EmailTemplate',
        sourceId: template.id,
        sourceEmailTemplateId: template.id,
        targetModel: 'Token',
        targetId: token.id,
        targetTokenId: token.id,
        actions: ['manage'],
      },
    });
    const grantedFetch = createTestApp({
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

    // Template-only text edit succeeds.
    expect(
      (await grantedFetch(patch(`/api/v1/emailTemplate/${template.id}`, { name: 'Updated' })))
        .status,
    ).toBe(200);

    // Inline component create AND update both require db:EmailComponent permission and return 403.
    const withNewComponent = body(
      '{{#component:shared-banner}}<mj-text>Hijacked</mj-text>{{/component:shared-banner}}',
    );
    expect(
      (
        await grantedFetch(
          patch(`/api/v1/emailTemplate/${template.id}`, { mjml: withNewComponent }),
        )
      ).status,
    ).toBe(403);

    const existingSlug = slug();
    await testDb.emailComponent.create({
      data: {
        slug: existingSlug,
        locale: 'en',
        mjml: '<mj-text>Original</mj-text>',
        ownerModel: 'Organization',
        organizationId: org.id,
      },
    });
    const withExistingComponent = body(
      `{{#component:${existingSlug}}}<mj-text>Tampered</mj-text>{{/component:${existingSlug}}}`,
    );
    expect(
      (
        await grantedFetch(
          patch(`/api/v1/emailTemplate/${template.id}`, { mjml: withExistingComponent }),
        )
      ).status,
    ).toBe(403);
  });

  it("keeps a member's own emails from the organization's admins and viewers", async () => {
    const { entity: member, context } = await createOrganizationUser(
      { role: 'member' },
      { organization: org },
    );
    const { entity: viewer } = await createOrganizationUser(
      { role: 'viewer' },
      { organization: org },
    );
    const { entity: memberRow } = await createEmailTemplate({
      slug: slug(),
      ownerModel: 'OrganizationUser',
      organizationId: org.id,
      userId: context.user.id,
      locale: 'en',
      mjml: CLEAN,
    });
    const rowPath = `/api/v1/emailTemplate/${memberRow.id}`;
    const fetchAs = (user: User, organizationUser: OrganizationUser) =>
      createTestApp({ mockUser: user, mockOrganizationUsers: [organizationUser], mount }).fetch;
    const viewerUser = await testDb.user.findUniqueOrThrow({ where: { id: viewer.userId } });

    expect((await adminFetch(get(rowPath))).status).toBe(403);
    expect((await adminFetch(patch(rowPath, { name: 'Read it' }))).status).toBe(403);
    expect((await fetchAs(viewerUser, viewer)(get(rowPath))).status).toBe(403);
    expect((await fetchAs(context.user, member)(get(rowPath))).status).toBe(200);
  });

  it('refuses a slug outside the slug pattern and treats an inherited object key as an unknown slug', async () => {
    const draft = { name: 'Bad', subject: 'Hi', mjml: CLEAN };
    expect((await adminFetch(post(orgPath(), { ...draft, slug: 'Bad Slug!/..' }))).status).toBe(
      422,
    );
    expect(
      (await adminFetch(post(orgPath('/preview'), { mjml: CLEAN, slug: 'constructor' }))).status,
    ).toBe(200);
  });

  it('lists its emails in every locale', async () => {
    const created = await adminFetch(
      post(orgPath(), {
        slug: slug(),
        locale: 'fr',
        name: 'Bienvenue',
        subject: 'Salut',
        mjml: CLEAN,
      }),
    );
    const { data: french } = await parseSuccessBody<EmailTemplate>(created);
    const { data } = await parseSuccessBody<LibraryRow[]>(await adminFetch(get(orgPath())));
    expect(data.map((row) => row.id)).toContain(french.id);
  });

  it('an override keeps the kind of the email it overrides, and only the platform starts a system email', async () => {
    const reset = slug();
    await createEmailTemplate({
      slug: reset,
      ownerModel: 'default',
      locale: 'en',
      kind: 'system',
      mjml: CLEAN,
    });
    const draft = { slug: reset, name: 'Reset', subject: 'Hi', mjml: CLEAN };

    expect((await adminFetch(post(orgPath(), { ...draft, kind: 'marketing' }))).status).toBe(422);
    const { data: override } = await parseSuccessBody<EmailTemplate>(
      await adminFetch(post(orgPath(), draft)),
    );
    expect(override.kind).toBe('system');
    expect(
      (await adminFetch(patch(`/api/v1/emailTemplate/${override.id}`, { kind: 'activity' })))
        .status,
    ).toBe(422);
    expect(
      (await adminFetch(post(orgPath(), { ...draft, slug: slug(), kind: 'system' }))).status,
    ).toBe(422);
  });

  it('a user authors their own emails at /me and fetches owner-scoped lenses via GET', async () => {
    const emailSlug = slug();
    const created = await adminFetch(
      post('/api/v1/me/emailTemplates', {
        slug: emailSlug,
        name: 'Mine',
        subject: 'Hi',
        mjml: CLEAN,
      }),
    );
    expect(created.status).toBe(201);
    const { data } = await parseSuccessBody<EmailTemplate>(created);
    expect([data.ownerModel, data.userId]).toEqual(['User', admin.id]);

    const meLens = await adminFetch(get(`/api/v1/me/emailTemplate/lens?slug=${emailSlug}`));
    expect(meLens.status).toBe(200);
    const orgLens = await adminFetch(
      get(`/api/v1/organization/${org.id}/emailTemplate/lens?slug=${emailSlug}`),
    );
    expect(orgLens.status).toBe(200);
    expect(
      (
        await outsiderFetch(
          get(`/api/v1/organization/${org.id}/emailTemplate/lens?slug=${emailSlug}`),
        )
      ).status,
    ).toBe(403);
  });

  it('honors submodelPermission on readMany so a tenantPermissionRule on db:EmailTemplate admits the list', async () => {
    const emailSlug = slug();
    await createEmailTemplate({
      slug: emailSlug,
      ownerModel: 'Organization',
      organizationId: org.id,
    });
    expect((await outsiderFetch(get(orgPath()))).status).toBe(403);

    await testDb.organization.update({
      where: { id: org.id },
      data: { tenantPermissionRules: { 'db:EmailTemplate': { read: true } } },
    });

    const listRes = await outsiderFetch(get(orgPath()));
    expect(listRes.status).toBe(200);
    const { data } = await parseSuccessBody<LibraryRow[]>(listRes);
    expect(data.some((row) => row.slug === emailSlug && row.ownership === 'own')).toBe(true);
  });
});
