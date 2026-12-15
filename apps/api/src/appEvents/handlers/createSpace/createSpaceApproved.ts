/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type CreateSpaceApprovedPayload = InquiryWithIncludes;

export const createSpaceApproved = makeAppEvent<CreateSpaceApprovedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
