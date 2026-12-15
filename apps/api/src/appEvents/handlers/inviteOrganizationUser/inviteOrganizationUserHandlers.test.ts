import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db';
import {
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
} from '@template/db/generated/client/enums';
import { nullAuditActor } from '@template/db/lib/auditActorContext';
import { buildInquiry, cleanupTouchedTables } from '@template/db/test';
import { channelKey } from '@template/shared/ws';
import { inviteOrganizationUserApproved } from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserApproved';
import { inviteOrganizationUserChangesRequested } from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserChangesRequested';
import { inviteOrganizationUserDenied } from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserDenied';
import { inviteOrganizationUserSent } from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserSent';
import type { AppEventPayload } from '#/appEvents/types';
import * as enqueueModule from '#/jobs/enqueue';
import * as pubsubModule from '#/ws/pubsub';

const inquiryEvent = async (
  name: string,
  overrides: Record<string, unknown> = {},
): Promise<AppEventPayload> => {
  const { entity } = await buildInquiry({
    id: 'inq-1',
    type: InquiryType.inviteOrganizationUser,
    status: InquiryStatus.sent,
    content: { role: 'member' },
    sourceModel: InquiryResourceModel.Organization,
    sourceOrganizationId: 'org-1',
    targetModel: InquiryResourceModel.User,
    targetUserId: 'user-target',
  });
  return {
    id: Bun.randomUUIDv7(),
    name,
    actor: { ...nullAuditActor, actorUserId: 'user-source' },
    data: { ...entity, ...overrides },
  };
};

const expectedKey = { _id: 'inquiryRead', path: { id: 'inq-1' } };
const expectedChannel = channelKey(expectedKey);
const expectedMessage = { category: 'query', action: 'refetch', key: expectedKey };

describe('inviteOrganizationUser app event handlers', () => {
  let enqueueSpy: ReturnType<typeof spyOn<typeof enqueueModule, 'enqueueJob'>>;
  let wsSpy: ReturnType<typeof spyOn<typeof pubsubModule, 'sendToChannel'>>;

  beforeEach(() => {
    enqueueSpy = spyOn(enqueueModule, 'enqueueJob').mockResolvedValue({ jobId: 'job-1' } as never);
    wsSpy = spyOn(pubsubModule, 'sendToChannel').mockResolvedValue(undefined);
  });

  afterEach(async () => {
    enqueueSpy.mockRestore();
    wsSpy.mockRestore();
    await cleanupTouchedTables(db);
  });

  it('inviteOrganizationUser.sent enqueues the invitation email and refetches inquiryRead', async () => {
    await inviteOrganizationUserSent(await inquiryEvent('inviteOrganizationUser.sent'));

    expect(enqueueSpy).toHaveBeenCalledTimes(1);
    expect(enqueueSpy.mock.calls[0]?.[0]).toBe('planEmailDeliveries');
    expect(enqueueSpy.mock.calls[0]?.[1]).toEqual({
      template: 'inquiry-invite-organization-user',
      data: { inquiryId: 'inq-1' },
      eventName: 'inviteOrganizationUser.sent',
    });
    expect(wsSpy).toHaveBeenCalledWith(expectedChannel, expectedMessage);
  });

  it('inviteOrganizationUser.sent skips email when targetUserId is null', async () => {
    await inviteOrganizationUserSent(
      await inquiryEvent('inviteOrganizationUser.sent', { targetUserId: null }),
    );

    expect(enqueueSpy).not.toHaveBeenCalled();
    expect(wsSpy).toHaveBeenCalledWith(expectedChannel, expectedMessage);
  });

  it.each([
    ['inviteOrganizationUser.approved', inviteOrganizationUserApproved],
    ['inviteOrganizationUser.denied', inviteOrganizationUserDenied],
    ['inviteOrganizationUser.changesRequested', inviteOrganizationUserChangesRequested],
  ] as const)('%s refetches inquiryRead without sending email', async (name, handler) => {
    await handler(await inquiryEvent(name));

    expect(enqueueSpy).not.toHaveBeenCalled();
    expect(wsSpy).toHaveBeenCalledWith(expectedChannel, expectedMessage);
  });
});
