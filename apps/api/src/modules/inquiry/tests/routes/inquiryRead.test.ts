import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Inquiry,
  Organization,
  OrganizationUser,
  User,
} from '@template/db/generated/client/client';
import {
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
} from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import {
  cleanupTouchedTables,
  createInquiry,
  createOrganization,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { inquiryRouter } from '#/modules/inquiry';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const mount: MountFn[] = [(app) => app.route('/api/v1/inquiry', inquiryRouter)];

describe('GET /api/v1/inquiry/:id', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let admin: User;
  let org: Organization;
  let adminOrgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity: u } = await createUser();
    admin = u;
    const { entity: o } = await createOrganization();
    org = o;
    const { entity: ou } = await createOrganizationUser(
      { role: 'admin' },
      { user: admin, organization: org },
    );
    adminOrgUser = ou;

    const harness = createTestApp({
      mockUser: admin,
      mockOrganizationUsers: [adminOrgUser],
      mount,
    });
    fetch = harness.fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('returns the inquiry with its audit history', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });
    const written = await db.auditLog.findMany({ where: { subjectInquiryId: inquiry.id } });
    expect(written.map(({ action }) => action)).toEqual(['create']);

    const response = await fetch(get(`/api/v1/inquiry/${inquiry.id}`));
    const { data } = await parseSuccessBody<Inquiry & { auditLogsAsSubject: { id: string }[] }>(
      response,
    );

    expect(response.status).toBe(200);
    expect(data.auditLogsAsSubject.map(({ id }) => id)).toEqual([written[0]?.id]);
  });

  it('omits tenantPermissionRules and jwtVersion from inquiry parties and nested audit logs', async () => {
    const { entity: invitee } = await createUser();
    const rules = { 'db:Contact': { read: true } };
    await db.organization.update({
      where: { id: org.id },
      data: { tenantPermissionRules: rules },
    });
    await db.user.update({
      where: { id: invitee.id },
      data: { tenantPermissionRules: rules },
    });
    await db.user.update({
      where: { id: admin.id },
      data: { tenantPermissionRules: rules },
    });

    const { entity: inquiry } = await auditActorContext.scope(
      { ...nullAuditActor, actorUserId: admin.id },
      () =>
        createInquiry({
          type: InquiryType.inviteOrganizationUser,
          status: InquiryStatus.sent,
          sourceModel: InquiryResourceModel.Organization,
          sourceOrganizationId: org.id,
          targetModel: InquiryResourceModel.User,
          targetUserId: invitee.id,
          content: { organizationId: org.id, role: 'member' },
        }),
    );

    const response = await fetch(get(`/api/v1/inquiry/${inquiry.id}`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<{
      auditLogsAsSubject: { actorUser: { id: string } | null }[];
    }>(response);

    expect(data.auditLogsAsSubject.some((log) => log.actorUser?.id === admin.id)).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/tenantPermissionRules|jwtVersion/);
  });

  it('target can read inquiry sent to them', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const targetFetch = createTestApp({ mockUser: invitee, mount }).fetch;
    const response = await targetFetch(get(`/api/v1/inquiry/${inquiry.id}`));
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.id).toBe(inquiry.id);
  });

  it('unrelated user cannot read inquiry', async () => {
    const { entity: invitee } = await createUser();
    const { entity: stranger } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const strangerFetch = createTestApp({ mockUser: stranger, mount }).fetch;
    const response = await strangerFetch(get(`/api/v1/inquiry/${inquiry.id}`));
    expect(response.status).toBe(403);
  });

  it('returns 404 for unknown id', async () => {
    const response = await fetch(get(`/api/v1/inquiry/${Bun.randomUUIDv7()}`));
    expect(response.status).toBe(404);
  });
});
