import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import {
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
} from '@template/db/generated/client/enums';
import { nullAuditActor } from '@template/db/lib/auditActorContext';
import { buildInquiry } from '@template/db/test';
import { WS_CHANNELS } from '@template/shared/ws';
import * as emailChannel from '#/appEvents/channels/email';
import * as wsChannel from '#/appEvents/channels/websocket';
import { appEventHandlers } from '#/appEvents/handlers';
import type { InquiryAppEventName } from '#/appEvents/handlers/inquiry';
import type { AppEventPayload } from '#/appEvents/types';
import { observeRegistry } from '#/lib/observe';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

const buildInquiryWithIncludes = async (
  overrides: Partial<InquiryWithIncludes> = {},
): Promise<InquiryWithIncludes> => {
  const { entity } = await buildInquiry({
    type: InquiryType.inviteOrganizationUser,
    status: InquiryStatus.sent,
    sourceModel: InquiryResourceModel.Organization,
    sourceOrganizationId: 'org-1',
    targetModel: InquiryResourceModel.User,
    targetUserId: 'user-1',
    content: { organizationId: 'org-1', role: 'member' },
  });
  return {
    ...entity,
    sourceUser: null,
    sourceOrganization: null,
    sourceSpace: null,
    sourceToken: null,
    sourceIntegration: null,
    targetUser: null,
    targetOrganization: null,
    targetSpace: null,
    targetToken: null,
    targetIntegration: null,
    auditLogsAsSubject: [],
    ...overrides,
  } as InquiryWithIncludes;
};

const inquiryAppEvent = (
  name: InquiryAppEventName,
  inquiry: InquiryWithIncludes,
): AppEventPayload => ({
  id: 'evt-1',
  name,
  actor: nullAuditActor,
  data: inquiry as unknown as Record<string, unknown>,
});

describe('inquiry appEvent handlers', () => {
  const spies: Array<{ mockRestore(): void }> = [];

  const stubChannels = () => {
    const emailSpy = spyOn(emailChannel, 'deliverEmailHandoffs').mockResolvedValue(undefined);
    const wsSpy = spyOn(wsChannel, 'deliverWSHandoffs').mockResolvedValue(undefined);
    const observeSpy = spyOn(observeRegistry, 'broadcast').mockResolvedValue([]);
    spies.push(emailSpy, wsSpy, observeSpy);
    return { emailSpy, wsSpy };
  };

  afterEach(() => {
    for (const spy of spies.splice(0)) spy.mockRestore();
  });

  it('inviteOrganizationUser.sent delivers the invite email and inquiryRead refetch', async () => {
    const { emailSpy, wsSpy } = stubChannels();
    const inquiry = await buildInquiryWithIncludes({ id: 'inq-1', targetUserId: 'user-42' });

    await appEventHandlers['inviteOrganizationUser.sent'](
      inquiryAppEvent('inviteOrganizationUser.sent', inquiry),
    );

    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(emailSpy.mock.calls[0]?.[1]).toEqual([
      { template: 'inquiry-invite-organization-user', data: { inquiryId: 'inq-1' } },
    ]);
    expect(wsSpy).toHaveBeenCalledTimes(1);
    expect(wsSpy.mock.calls[0]?.[0]?.[0]).toMatchObject({
      kind: 'channels',
      target: { channels: [WS_CHANNELS.inquiryRead.name('inq-1')] },
    });
  });

  it('inviteOrganizationUser.sent skips email when targetUserId is null and still refetches', async () => {
    const { emailSpy, wsSpy } = stubChannels();
    const inquiry = await buildInquiryWithIncludes({ id: 'inq-2', targetUserId: null });

    await appEventHandlers['inviteOrganizationUser.sent'](
      inquiryAppEvent('inviteOrganizationUser.sent', inquiry),
    );

    expect(emailSpy).not.toHaveBeenCalled();
    expect(wsSpy).toHaveBeenCalledTimes(1);
  });

  it.each<InquiryAppEventName>([
    'inviteOrganizationUser.approved',
    'inviteOrganizationUser.denied',
    'inviteOrganizationUser.changesRequested',
    'inviteOrganizationUser.canceled',
    'createSpace.sent',
    'createSpace.approved',
    'transferSpace.canceled',
    'changeEntitlements.denied',
  ])('%s delivers inquiryRead refetch and no email', async (name) => {
    const { emailSpy, wsSpy } = stubChannels();
    const inquiry = await buildInquiryWithIncludes({ id: 'inq-3' });

    await appEventHandlers[name](inquiryAppEvent(name, inquiry));

    expect(emailSpy).not.toHaveBeenCalled();
    expect(wsSpy).toHaveBeenCalledTimes(1);
    expect(wsSpy.mock.calls[0]?.[0]?.[0]).toMatchObject({
      kind: 'channels',
      target: { channels: [WS_CHANNELS.inquiryRead.name('inq-3')] },
    });
  });
});
