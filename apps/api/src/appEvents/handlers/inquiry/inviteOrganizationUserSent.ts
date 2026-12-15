/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import type { AppEventHandlerDefinition } from '#/appEvents/types';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export const inviteOrganizationUserSentOverride: AppEventHandlerDefinition<InquiryWithIncludes> = {
  email: (inquiry) => {
    if (!inquiry.targetUserId) return null;
    return [
      {
        template: 'inquiry-invite-organization-user',
        data: { inquiryId: inquiry.id },
      },
    ];
  },
};
