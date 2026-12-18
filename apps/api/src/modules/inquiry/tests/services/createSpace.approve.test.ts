import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import type { Organization } from '@template/db/generated/client/client';
import {
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
  PlatformRole,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createInquiry,
  createOrganization,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import * as emitModule from '#/appEvents/emit';
import { inquiryRouter } from '#/modules/inquiry';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

const mount: MountFn[] = [(app) => app.route('/api/v1/inquiry', inquiryRouter)];

describe('handler: createSpace — approve', () => {
  let db: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let adminFetch: ReturnType<typeof createTestApp>['fetch'];

  beforeEach(async () => {
    const { entity: owner } = await createUser();
    const { entity: superadmin } = await createUser({ platformRole: PlatformRole.superadmin });
    const { entity: o } = await createOrganization();
    org = o;
    await createOrganizationUser({ role: 'owner' }, { user: owner, organization: org });

    const harness = createTestApp({ mockUser: superadmin, mount });
    adminFetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('approve creates the space under the source org, stores spaceId in resolution, and emits createSpace.approved', async () => {
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.createSpace,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.admin,
      content: { name: 'Approved Space', slug: 'approved-space' },
    });

    const emitted: Array<{ name: string; resolution: unknown; auditCount: number }> = [];
    const originalEmit = emitModule.emitAppEvent;
    const emitSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      const payload = data as { resolution?: unknown; auditLogsAsSubject?: unknown[] };
      emitted.push({
        name,
        resolution: payload.resolution,
        auditCount: payload.auditLogsAsSubject?.length ?? 0,
      });
      return originalEmit(name, data);
    }) as typeof emitModule.emitAppEvent);

    try {
      const response = await adminFetch(
        post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
          expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
          status: 'approved',
        }),
      );
      expect(response.status).toBe(200);
      const { data } = await parseSuccessBody<{
        resolution: { spaceId?: string };
        auditLogsAsSubject: Array<{ action: string }>;
      }>(response);

      const space = await db.space.findFirst({
        where: { slug: 'approved-space', organizationId: org.id },
      });
      expect(space).toBeTruthy();
      expect(space?.name).toBe('Approved Space');
      expect(data.resolution.spaceId).toBe(space!.id);
      const updateAudits = data.auditLogsAsSubject.filter((row) => row.action === 'update');
      expect(updateAudits).toHaveLength(1);
      expect(emitted).toEqual([
        {
          name: 'createSpace.approved',
          resolution: { spaceId: space!.id },
          auditCount: data.auditLogsAsSubject.length,
        },
      ]);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('deny does not create a space', async () => {
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.createSpace,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.admin,
      content: { name: 'Denied Space', slug: 'denied-space' },
    });

    await adminFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
      }),
    );

    const space = await db.space.findFirst({ where: { slug: 'denied-space' } });
    expect(space).toBeNull();
  });

  it('a deny stores nothing the handler did not produce', async () => {
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.createSpace,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: org.id,
      targetModel: InquiryResourceModel.admin,
      content: { name: 'Forged Space', slug: 'forged-space' },
    });

    await adminFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
        explanation: 'no',
        spaceId: 'forged',
      }),
    );

    const stored = await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } });
    expect(stored.resolution).toEqual({ explanation: 'no' });
  });
});
