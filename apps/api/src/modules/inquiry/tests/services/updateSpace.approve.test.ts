import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import type { Organization, Space } from '@template/db/generated/client/client';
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
  createSpace,
  createUser,
} from '@template/db/test';
import * as emitModule from '#/appEvents/emit';
import { inquiryRouter } from '#/modules/inquiry';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

const mount: MountFn[] = [(app) => app.route('/api/v1/inquiry', inquiryRouter)];

describe('handler: updateSpace — approve', () => {
  let db: ReturnType<typeof createTestApp>['db'];
  let org: Organization;
  let space: Space;
  let adminFetch: ReturnType<typeof createTestApp>['fetch'];

  beforeEach(async () => {
    const { entity: superadmin } = await createUser({ platformRole: PlatformRole.superadmin });
    const { entity: o } = await createOrganization();
    org = o;
    await createOrganizationUser({ role: 'owner' }, { user: superadmin, organization: org });
    const { entity: s } = await createSpace({ slug: 'original-slug' }, { organization: org });
    space = s;

    const harness = createTestApp({ mockUser: superadmin, mount });
    adminFetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('approve updates the space with content fields and emits updateSpace.approved with the updated sourceSpace', async () => {
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.updateSpace,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Space,
      sourceOrganizationId: space.organizationId,
      sourceSpaceId: space.id,
      targetModel: InquiryResourceModel.admin,
      content: { slug: 'updated-slug' },
    });

    const emitted: Array<{ name: string; sourceSpaceSlug?: string }> = [];
    const originalEmit = emitModule.emitAppEvent;
    const emitSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      if (name === 'updateSpace.approved') {
        emitted.push({
          name,
          sourceSpaceSlug: (data as { sourceSpace?: { slug?: string } }).sourceSpace?.slug,
        });
      }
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
      const { data } = await parseSuccessBody<{ sourceSpace?: { slug?: string } }>(response);

      const updated = await db.space.findUniqueOrThrow({ where: { id: space.id } });
      expect(updated.slug).toBe('updated-slug');
      expect(data.sourceSpace?.slug).toBe('updated-slug');
      expect(emitted).toEqual([{ name: 'updateSpace.approved', sourceSpaceSlug: 'updated-slug' }]);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('deny does not update the space', async () => {
    const { entity: inquiry } = await createInquiry({
      type: InquiryType.updateSpace,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Space,
      sourceOrganizationId: space.organizationId,
      sourceSpaceId: space.id,
      targetModel: InquiryResourceModel.admin,
      content: { slug: 'denied-slug' },
    });

    await adminFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: 'denied',
      }),
    );

    const unchanged = await db.space.findUniqueOrThrow({ where: { id: space.id } });
    expect(unchanged.slug).toBe('original-slug');
  });
});
