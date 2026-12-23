import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import type { Inquiry, Organization, User } from '@template/db/generated/client/client';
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
import { baseResolutionInputSchema } from '@template/shared/inquiry';
import { z } from 'zod';
import * as emitModule from '#/appEvents/emit';
import { inquiryRouter } from '#/modules/inquiry';
import { inquiryServices } from '#/modules/inquiry/services';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

const mount: MountFn[] = [(app) => app.route('/api/v1/inquiry', inquiryRouter)];

describe('POST /api/v1/inquiry/:id/resolve', () => {
  let db: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let targetUser: User;

  beforeEach(async () => {
    const { entity: sourceUser } = await createUser();
    const { entity: o } = await createOrganization();
    org = o;
    await createOrganizationUser({ role: 'admin' }, { user: sourceUser, organization: org });

    const { entity: tu } = await createUser();
    targetUser = tu;

    db = createTestApp({ mockUser: targetUser, mount }).db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('sets status to approved', async () => {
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
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
      }),
    );
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.approved);
  });

  it('drops a resolve body field that only the stored resolution schema carries', async () => {
    const originalResolutionSchema = inquiryServices.inviteOrganizationUser.resolutionSchema;
    inquiryServices.inviteOrganizationUser.resolutionSchema = baseResolutionInputSchema.extend({
      decidedByRule: z.string().optional(),
    });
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
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
        explanation: 'Welcome',
        decidedByRule: 'set-by-the-request',
      }),
    );
    inquiryServices.inviteOrganizationUser.resolutionSchema = originalResolutionSchema;

    const record = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
    expect(response.status).toBe(200);
    expect(record.resolution).toEqual({ explanation: 'Welcome' });
  });

  it('approving an invite for someone already a not-deleted member leaves their role alone', async () => {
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
    const { entity: member } = await createOrganizationUser(
      { role: 'owner' },
      { user: invitee, organization: org },
    );

    const response = await createTestApp({ mockUser: invitee, mount }).fetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
      }),
    );

    expect(response.status).toBe(409);
    expect((await db.organizationUser.findUniqueOrThrow({ where: { id: member.id } })).role).toBe(
      'owner',
    );
  });

  it('returns both sides in the response', async () => {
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
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
      }),
    );
    const { data } = await parseSuccessBody<Record<string, unknown>>(response);

    expect(response.status).toBe(200);
    expect(data.sourceOrganization).toMatchObject({ id: org.id });
    expect(data.targetUser).toMatchObject({ id: invitee.id });
  });

  it('stores the resolution through its schema, dropping keys it does not define', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { role: 'member' },
    });

    const targetFetch = createTestApp({ mockUser: invitee, mount }).fetch;
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
        explanation: 'Not now',
        role: 'owner',
      }),
    );

    expect(response.status).toBe(200);
    const stored = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
    expect(stored.resolution).toEqual({ explanation: 'Not now' });
  });

  it('sets status to denied', async () => {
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
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
      }),
    );
    const { data } = await parseSuccessBody<Inquiry>(response);

    expect(response.status).toBe(200);
    expect(data.status).toBe(InquiryStatus.denied);
  });

  it('rejects resolving an expired inquiry with approved', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
      expiresAt: new Date('2020-01-01'),
    });

    const targetFetch = createTestApp({ mockUser: invitee, mount }).fetch;
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
      }),
    );
    expect(response.status).toBe(410);
  });

  it('rejects resolving an expired inquiry with denied', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
      expiresAt: new Date('2020-01-01'),
    });

    const targetFetch = createTestApp({ mockUser: invitee, mount }).fetch;
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
      }),
    );
    expect(response.status).toBe(410);
  });

  it('rejects resolving an already resolved inquiry', async () => {
    const { entity: invitee } = await createUser();
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.inviteOrganizationUser,
      status: InquiryStatus.approved,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: invitee.id,
      content: { organizationId: org.id, role: 'member' },
    });

    const targetFetch = createTestApp({ mockUser: invitee, mount }).fetch;
    const response = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'approved',
      }),
    );
    expect(response.status).toBe(400);
  });

  it.each([
    ['approved', 'inviteOrganizationUser.approved'],
    ['denied', 'inviteOrganizationUser.denied'],
    ['changesRequested', 'inviteOrganizationUser.changesRequested'],
  ] as const)('resolving as %s emits %s with the updated status', async (status, expectedEvent) => {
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

    const emitted: Array<{ name: string; status: string }> = [];
    const originalEmit = emitModule.emitAppEvent;
    const emitSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      emitted.push({ name, status: (data as { status: string }).status });
      return originalEmit(name, data);
    }) as typeof emitModule.emitAppEvent);

    try {
      const response = await createTestApp({ mockUser: invitee, mount }).fetch(
        post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
          expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
          status,
        }),
      );
      expect(response.status).toBe(200);
      expect(emitted).toEqual([{ name: expectedEvent, status }]);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('a failing handleApprove rolls back the status and emits no event', async () => {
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
    await createOrganizationUser({ role: 'owner' }, { user: invitee, organization: org });

    const emitted: string[] = [];
    const originalEmit = emitModule.emitAppEvent;
    const emitSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      emitted.push(name);
      return originalEmit(name, data);
    }) as typeof emitModule.emitAppEvent);

    try {
      const response = await createTestApp({ mockUser: invitee, mount }).fetch(
        post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
          expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
          status: 'approved',
        }),
      );
      expect(response.status).toBe(409);
      expect(emitted).toEqual([]);
      const stored = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
      expect(stored.status).toBe(InquiryStatus.sent);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('optional resolution hook runs inside the transaction and merges returned fields into resolution', async () => {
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

    const service = inquiryServices[InquiryType.inviteOrganizationUser];
    const originalHandleDeny = service.handleDeny;
    let ranInTxn = false;
    service.handleDeny = async () => {
      ranInTxn = db.isInTxn();
      return { explanation: 'hook-computed' };
    };

    try {
      const response = await createTestApp({ mockUser: invitee, mount }).fetch(
        post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
          expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
          status: 'denied',
        }),
      );
      expect(response.status).toBe(200);
      expect(ranInTxn).toBe(true);
      const stored = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
      expect(stored.resolution).toEqual({ explanation: 'hook-computed' });
    } finally {
      service.handleDeny = originalHandleDeny;
    }
  });
});
