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

  it('sends a draft inquiry', async () => {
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
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.sent);
    expect(data.sentAt).toBeTruthy();
  });

  it('sets expiresAt when sending a draft', async () => {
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
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.expiresAt).not.toBeNull();
    expect(new Date(data.expiresAt!).getTime()).toBeGreaterThan(Date.now());
  });

  it('returns both sides in the response', async () => {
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
    const { data } = await parseSuccessBody<Record<string, unknown>>(response);

    expect(response.status).toBe(200);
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

  it('auto-approves and returns status approved', async () => {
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
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.approved);
  });

  it('auto-approve uses the sent inquiry (not stale draft) when resolving', async () => {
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

    await fetch(
      post(`/api/v1/inquiry/${inquiry.id}/send`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
      }),
    );

    const record = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
    expect(record.status).toBe(InquiryStatus.approved);
    expect(record.sentAt).not.toBeNull();
  });

  it('auto-approve runs handler side effects (creates OrganizationUser)', async () => {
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
    expect(response.status).toBe(200);

    const membership = await db.organizationUser.findUnique({
      where: { organizationId_userId: { organizationId: org.id, userId: invitee.id } },
    });
    expect(membership).not.toBeNull();
    expect(membership?.role).toBe('member');
  });

  it('auto-approve response carries both sides', async () => {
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
    const { data } = await parseSuccessBody<Record<string, unknown>>(response);

    expect(data.targetUser).toMatchObject({ id: invitee.id });
    expect(data.sourceOrganization).toMatchObject({ id: org.id });
  });

  it('auto-approve response matches the final sent-side inquiry record', async () => {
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
      Record<string, unknown> & { auditLogsAsSubject?: unknown[] }
    >(response);

    const record = await db.inquiry.findUniqueOrThrow({
      where: { id: inquiry.id },
      include: {
        targetUser: true,
        targetOrganization: true,
        targetSpace: true,
        auditLogsAsSubject: true,
      },
    });

    expect(response.status).toBe(200);
    expect(data.status).toBe(record.status);
    expect(data.updatedAt).toBe(record.updatedAt.toISOString());
    expect(data.auditLogsAsSubject?.length).toBe(record.auditLogsAsSubject.length);
    expect(data.targetUser).toMatchObject({ id: invitee.id });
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
