/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type InviteOrganizationUserDeniedPayload = InquiryWithIncludes;

export const inviteOrganizationUserDenied = makeAppEvent<InviteOrganizationUserDeniedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
