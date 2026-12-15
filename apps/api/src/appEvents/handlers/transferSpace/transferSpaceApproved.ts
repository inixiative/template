/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type TransferSpaceApprovedPayload = InquiryWithIncludes;

export const transferSpaceApproved = makeAppEvent<TransferSpaceApprovedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
