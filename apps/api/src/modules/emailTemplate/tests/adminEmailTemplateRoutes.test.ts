import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createEmailTemplate,
  createOrganization,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { adminRouter } from '#/routes/admin';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, post } from '#tests/utils/request';

const CLEAN =
  '<mjml><mj-head><mj-preview>Your account</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hello</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>';

const mount: MountFn[] = [(app) => app.route('/api/admin', adminRouter)];

describe('platform email template routes', () => {
  let superadminFetch: ReturnType<typeof createTestApp>['fetch'];
  let userFetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];

  beforeEach(async () => {
    const superadmin = (await createUser({ platformRole: PlatformRole.superadmin })).entity;
    const harness = createTestApp({ mockUser: superadmin, mount });
    superadminFetch = harness.fetch;
    testDb = harness.db;
    userFetch = createTestApp({ mockUser: (await createUser()).entity, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  const slug = () => `platform-${nextFactorySequenceNumber()}`;
  const draft = (overrides: Record<string, unknown>) => ({
    slug: slug(),
    name: 'Account notice',
    subject: 'Hi',
    mjml: CLEAN,
    ...overrides,
  });

  it('lists all rows across owners by default and filters by ownerModel via searchFields', async () => {
    const defaultSlug = slug();
    const adminSlug = slug();
    await createEmailTemplate({
      slug: defaultSlug,
      ownerModel: 'default',
      locale: 'en',
      mjml: CLEAN,
    });
    await createEmailTemplate({ slug: adminSlug, ownerModel: 'admin', locale: 'en', mjml: CLEAN });

    const all = (
      await parseSuccessBody<EmailTemplate[]>(
        await superadminFetch(get('/api/admin/emailTemplate?pageSize=1000')),
      )
    ).data
      .filter((row) => [defaultSlug, adminSlug].includes(row.slug))
      .map((row) => [row.slug, row.ownerModel])
      .sort();
    expect(all).toEqual(
      [
        [defaultSlug, 'default'],
        [adminSlug, 'admin'],
      ].sort(),
    );

    const listed = async (ownerModel: string) =>
      (
        await parseSuccessBody<EmailTemplate[]>(
          await superadminFetch(
            get(
              `/api/admin/emailTemplate?searchFields[ownerModel][equals]=${ownerModel}&pageSize=1000`,
            ),
          ),
        )
      ).data
        .filter((row) => [defaultSlug, adminSlug].includes(row.slug))
        .map((row) => [row.slug, row.ownerModel]);

    expect(await listed('default')).toEqual([[defaultSlug, 'default']]);
    expect(await listed('admin')).toEqual([[adminSlug, 'admin']]);
  });

  it('lets a platform tier start a system email and refuses a second one at the slug', async () => {
    const body = draft({ ownerModel: 'default', kind: 'system' });
    const created = await superadminFetch(post('/api/admin/emailTemplate', body));
    expect(created.status).toBe(201);
    const { data } = await parseSuccessBody<EmailTemplate>(created);
    expect([data.ownerModel, data.kind]).toEqual(['default', 'system']);

    expect((await superadminFetch(post('/api/admin/emailTemplate', body))).status).toBe(409);
  });

  it('lets the admin tier start a system email at its own slug, never at a default slug', async () => {
    const created = await superadminFetch(
      post('/api/admin/emailTemplate', draft({ ownerModel: 'admin', kind: 'system' })),
    );
    expect(created.status).toBe(201);
    const { data } = await parseSuccessBody<EmailTemplate>(created);
    expect([data.ownerModel, data.kind]).toEqual(['admin', 'system']);

    const defaultSlug = slug();
    await createEmailTemplate({
      slug: defaultSlug,
      ownerModel: 'default',
      locale: 'en',
      mjml: CLEAN,
    });
    const reserved = await superadminFetch(
      post('/api/admin/emailTemplate', draft({ slug: defaultSlug, ownerModel: 'admin' })),
    );
    expect(reserved.status).toBe(409);
  });

  it('validates polymorphic owner keys on admin create and blocks non-superadmins', async () => {
    const missingFk = await superadminFetch(
      post('/api/admin/emailTemplate', draft({ ownerModel: 'Organization' })),
    );
    expect(missingFk.status).toBe(422);

    const { entity: org } = await createOrganization();
    const orgCreated = await superadminFetch(
      post(
        '/api/admin/emailTemplate',
        draft({ ownerModel: 'Organization', organizationId: org.id }),
      ),
    );
    expect(orgCreated.status).toBe(201);
    const { data } = await parseSuccessBody<EmailTemplate>(orgCreated);
    expect([data.ownerModel, data.organizationId]).toEqual(['Organization', org.id]);

    expect((await userFetch(get('/api/admin/emailTemplate'))).status).toBe(403);
    expect(
      (await userFetch(post('/api/admin/emailTemplate', draft({ ownerModel: 'default' })))).status,
    ).toBe(403);
  });
});
