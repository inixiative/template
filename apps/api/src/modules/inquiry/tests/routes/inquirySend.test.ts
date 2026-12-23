import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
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
import {
  cleanupTouchedTables,
  createInquiry,
  createOrganization,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { type BaseResolution, baseResolutionInputSchema } from '@template/shared/inquiry';
import { z } from 'zod';
import * as emitModule from '#/appEvents/emit';
import { inquiryRouter } from '#/modules/inquiry';
import { inquiryServices } from '#/modules/inquiry/services';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

const mount: MountFn[] = [(app) => app.route('/api/v1/inquiry', inquiryRouter)];

describe('POST /api/v1/inquiry/:id/send', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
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
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('sends a draft with an expiry ahead and returns both sides', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.draft,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );
    const { data } = await parseSuccessBody<
      Inquiry & { sourceOrganization: unknown; targetUser: unknown }
    >(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.sent);
    expect(data.sentAt).toBeTruthy();
    expect(data.expiresAt).not.toBeNull();
    expect(new Date(data.expiresAt!).getTime()).toBeGreaterThan(Date.now());
    expect(data.targetUser).toMatchObject({ id: invitee.id });
    expect(data.sourceOrganization).toMatchObject({ id: org.id });
  });

  it('is a no-op for an already sent inquiry', async () => {
    const { entity: invitee } = await createUser();
    const sentAt = new Date(Date.now() - 86_400_000);
    const expiresAt = new Date(Date.now() + 86_400_000);
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sentAt,
      expiresAt,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.sent);
    expect(new Date(data.sentAt!).getTime()).toBe(sentAt.getTime());
    expect(new Date(data.expiresAt!).getTime()).toBe(expiresAt.getTime());
  });

  it('re-sends a changesRequested inquiry, keeping sentAt and refreshing expiresAt', async () => {
    const { entity: invitee } = await createUser();
    const sentAt = new Date(Date.now() - 86_400_000);
    const expiresAt = new Date(Date.now() + 60_000);
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.changesRequested,
      sentAt,
      expiresAt,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.sent);
    expect(new Date(data.sentAt!).getTime()).toBe(sentAt.getTime());
    expect(new Date(data.expiresAt!).getTime()).toBeGreaterThan(expiresAt.getTime());
  });

  it('rejects sending a resolved inquiry', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.denied,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );
    expect(response.status).toBe(400);
  });
});

describe('POST /api/v1/inquiry/:id/send — autoResolve', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let admin: User;
  let adminOrgUser: OrganizationUser;
  const originalAutoResolve = inquiryServices.inviteOrganizationUser.autoResolve;
  const originalResolutionSchema = inquiryServices.inviteOrganizationUser.resolutionSchema;
  const originalResolutionInputSchema =
    inquiryServices.inviteOrganizationUser.resolutionInputSchema;
  const resolutionWithDecidingRuleSchema = baseResolutionInputSchema.extend({
    decidedByRule: z.string().optional(),
  });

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
    db = harness.db;
  });

  beforeEach(() => {
    inquiryServices.inviteOrganizationUser.autoResolve = async () => ({
      status: InquiryStatus.approved,
    });
  });

  afterEach(() => {
    inquiryServices.inviteOrganizationUser.autoResolve = originalAutoResolve;
    inquiryServices.inviteOrganizationUser.resolutionSchema = originalResolutionSchema;
    inquiryServices.inviteOrganizationUser.resolutionInputSchema = originalResolutionInputSchema;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('rejects re-sending an expired changesRequested inquiry with 410', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.changesRequested,
      expiresAt: new Date(Date.now() - 60_000),
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );

    expect(response.status).toBe(410);
  });

  it('auto-approve emits inviteOrganizationUser.sent before inviteOrganizationUser.approved', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.draft,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const emitted: string[] = [];
    const originalEmit = emitModule.emitAppEvent;
    const orderSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      emitted.push(name);
      return originalEmit(name, data);
    }) as typeof emitModule.emitAppEvent);

    try {
      const response = await fetch(
        post(`/api/v1/inquiry/${inquiry.id}/send`, {
          expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        }),
      );
      expect(response.status).toBe(200);
      expect(
        emitted.filter(
          (e) => e === 'inviteOrganizationUser.sent' || e === 'inviteOrganizationUser.approved',
        ),
      ).toEqual(['inviteOrganizationUser.sent', 'inviteOrganizationUser.approved']);
    } finally {
      orderSpy.mockRestore();
    }
  });

  const sendDraftInvitation = async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.draft,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });
    const response = await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );
    const record = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
    const membership = await db.organizationUser.findUnique({
      where: { organizationId_userId: { organizationId: org.id, userId: invitee.id } },
    });
    return { response, record, membership };
  };

  it('auto-approves the sent inquiry, admits the invitee and returns the final record with both sides', async () => {
    const { response, record, membership } = await sendDraftInvitation();
    const { data } = await parseSuccessBody<
      Inquiry & { sourceOrganization: unknown; targetUser: unknown; auditLogsAsSubject: unknown[] }
    >(response);

    expect(response.status).toBe(200);
    expect(record.status).toBe(InquiryStatus.approved);
    expect(record.sentAt).not.toBeNull();
    expect(membership?.role).toBe('member');
    expect(data.status).toBe(record.status);
    expect(String(data.updatedAt)).toBe(record.updatedAt.toISOString());
    expect(data.auditLogsAsSubject).toHaveLength(
      await db.auditLog.count({ where: { subjectInquiryId: record.id } }),
    );
    expect(data.targetUser).toMatchObject({ id: record.targetUserId });
    expect(data.sourceOrganization).toMatchObject({ id: org.id });
  });

  it('auto-denies with the returned response and admits nobody', async () => {
    inquiryServices.inviteOrganizationUser.autoResolve = async () => ({
      status: InquiryStatus.denied,
      response: { explanation: 'Refused by a signup rule' },
    });

    const { response, record, membership } = await sendDraftInvitation();

    expect(response.status).toBe(200);
    expect(record.status).toBe(InquiryStatus.denied);
    expect(record.sentAt).not.toBeNull();
    expect(record.resolution).toEqual({ explanation: 'Refused by a signup rule' });
    expect(membership).toBeNull();
  });

  it('auto-requests changes and leaves the inquiry open to be sent again', async () => {
    inquiryServices.inviteOrganizationUser.autoResolve = async () => ({
      status: InquiryStatus.changesRequested,
      response: { explanation: 'Add a work email' },
    });

    const { response, record, membership } = await sendDraftInvitation();

    expect(response.status).toBe(200);
    expect(record.status).toBe(InquiryStatus.changesRequested);
    expect(record.resolution).toEqual({ explanation: 'Add a work email' });
    expect(record.expiresAt).not.toBeNull();
    expect(membership).toBeNull();
  });

  it('auto-cancels through cancelInquiry', async () => {
    inquiryServices.inviteOrganizationUser.autoResolve = async () => ({
      status: InquiryStatus.canceled,
    });

    const { response, record, membership } = await sendDraftInvitation();

    expect(response.status).toBe(200);
    expect(record.status).toBe(InquiryStatus.canceled);
    expect(record.sentAt).not.toBeNull();
    expect(record.expiresAt).toBeNull();
    expect(membership).toBeNull();
  });

  it('leaves the inquiry sent when autoResolve returns nothing', async () => {
    inquiryServices.inviteOrganizationUser.autoResolve = async () => {};

    const { response, record, membership } = await sendDraftInvitation();

    expect(response.status).toBe(200);
    expect(record.status).toBe(InquiryStatus.sent);
    expect(membership).toBeNull();
  });

  it('passes the request context to autoResolve', async () => {
    inquiryServices.inviteOrganizationUser.autoResolve = async (c) => {
      if (c.get('user')?.id !== admin.id) return;
      return { status: InquiryStatus.denied, response: { explanation: 'decided from the sender' } };
    };

    const { record } = await sendDraftInvitation();

    expect(record.status).toBe(InquiryStatus.denied);
    expect(record.resolution).toEqual({ explanation: 'decided from the sender' });
  });

  it('auto-approval with no response sends the request back as the response', async () => {
    const resolutionWithRoleSchema = baseResolutionInputSchema.extend({ role: z.string() });
    inquiryServices.inviteOrganizationUser.resolutionInputSchema = resolutionWithRoleSchema;
    inquiryServices.inviteOrganizationUser.resolutionSchema = resolutionWithRoleSchema;

    const { record } = await sendDraftInvitation();

    expect(record.status).toBe(InquiryStatus.approved);
    expect(record.resolution).toEqual({ role: 'member' });
  });

  it('records a computed resolution field that the response cannot carry', async () => {
    inquiryServices.inviteOrganizationUser.resolutionSchema = resolutionWithDecidingRuleSchema;
    inquiryServices.inviteOrganizationUser.autoResolve = async () => ({
      status: InquiryStatus.approved,
      response: { decidedByRule: 'set-by-the-response' } as BaseResolution,
      resolution: { decidedByRule: 'allow-listed-domain' } as Partial<BaseResolution>,
    });

    const { record, membership } = await sendDraftInvitation();

    expect(record.status).toBe(InquiryStatus.approved);
    expect(record.resolution).toEqual({ decidedByRule: 'allow-listed-domain' });
    expect(membership?.role).toBe('member');
  });
});
