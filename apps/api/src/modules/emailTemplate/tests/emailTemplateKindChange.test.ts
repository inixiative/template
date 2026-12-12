import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { EmailTemplate, Organization, User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { emailTemplateRouter } from '#/modules/emailTemplate';
import { organizationRouter } from '#/modules/organization';
import { adminRouter } from '#/routes/admin';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { parseSuccessBody, patch, post } from '#tests/utils/request';

const CLEAN =
  '<mjml><mj-head><mj-preview>Your account</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hello</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>';

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/emailTemplate', emailTemplateRouter);
    app.route('/api/admin', adminRouter);
  },
];

describe('changing the kind of an email others override', () => {
  let superadminFetch: ReturnType<typeof createTestApp>['fetch'];
  let tenantFetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let superadmin: User;

  beforeEach(async () => {
    const { entity: orgUser, context } = await createOrganizationUser({ role: 'admin' });
    org = context.organization;
    const tenant = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [orgUser],
      mount,
    });
    tenantFetch = tenant.fetch;
    testDb = tenant.db;
    superadmin = (await createUser({ platformRole: PlatformRole.superadmin })).entity;
    superadminFetch = createTestApp({ mockUser: superadmin, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  const createDefault = async (slug: string) =>
    (
      await parseSuccessBody<EmailTemplate>(
        await superadminFetch(
          post('/api/admin/emailTemplate', {
            slug,
            name: 'Notice',
            subject: 'Hi',
            mjml: CLEAN,
            ownerModel: 'default',
            kind: 'activity',
          }),
        ),
      )
    ).data;

  it('refuses the change while an override is pinned to the kind, and the override stays editable', async () => {
    const slug = `notice-${nextFactorySequenceNumber()}`;
    const parent = await createDefault(slug);
    const { data: override } = await parseSuccessBody<EmailTemplate>(
      await tenantFetch(
        post(`/api/v1/organization/${org.id}/emailTemplates`, {
          slug,
          name: 'Ours',
          subject: 'Hi',
          mjml: CLEAN,
        }),
      ),
    );

    const flip = await superadminFetch(
      patch(`/api/v1/emailTemplate/${parent.id}`, { kind: 'system' }),
    );
    expect(flip.status).toBe(422);

    const edit = await tenantFetch(
      patch(`/api/v1/emailTemplate/${override.id}`, { name: 'Renamed' }),
    );
    expect(edit.status).toBe(200);
  });

  it('refuses a newly created parent that would change the kind under an existing override', async () => {
    const slug = `notice-${nextFactorySequenceNumber()}`;
    const { data: child } = await parseSuccessBody<EmailTemplate>(
      await tenantFetch(
        post(`/api/v1/organization/${org.id}/emailTemplates`, {
          slug,
          name: 'Ours',
          subject: 'Hi',
          mjml: CLEAN,
          kind: 'activity',
        }),
      ),
    );
    const parent = await superadminFetch(
      post('/api/admin/emailTemplate', {
        slug,
        name: 'Notice',
        subject: 'Hi',
        mjml: CLEAN,
        ownerModel: 'default',
        kind: 'system',
      }),
    );
    expect(parent.status).toBe(422);
    expect(
      (await tenantFetch(patch(`/api/v1/emailTemplate/${child.id}`, { name: 'Renamed' }))).status,
    ).toBe(200);
    expect((await createDefault(slug)).kind).toBe('activity');
  });

  it('lets the platform change the kind of an email nobody overrides', async () => {
    const parent = await createDefault(`notice-${nextFactorySequenceNumber()}`);

    const flip = await superadminFetch(
      patch(`/api/v1/emailTemplate/${parent.id}`, { kind: 'system' }),
    );
    expect(flip.status).toBe(200);
    expect((await parseSuccessBody<EmailTemplate>(flip)).data.kind).toBe('system');
  });
});
