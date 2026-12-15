/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type InviteOrganizationUserSentPayload = InquiryWithIncludes;

export const inviteOrganizationUserSent = makeAppEvent<InviteOrganizationUserSentPayload>({
  email: (inquiry) => {
    if (!inquiry.targetUserId) return null;
    return [
      {
        template: 'inquiry-invite-organization-user',
        data: { inquiryId: inquiry.id },
      },
    ];
  },
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
