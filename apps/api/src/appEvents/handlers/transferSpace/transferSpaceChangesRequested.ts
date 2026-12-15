/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type TransferSpaceChangesRequestedPayload = InquiryWithIncludes;

export const transferSpaceChangesRequested = makeAppEvent<TransferSpaceChangesRequestedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
