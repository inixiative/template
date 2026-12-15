/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type TransferSpaceSentPayload = InquiryWithIncludes;

export const transferSpaceSent = makeAppEvent<TransferSpaceSentPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
