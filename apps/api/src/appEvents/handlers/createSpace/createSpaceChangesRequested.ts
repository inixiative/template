/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type CreateSpaceChangesRequestedPayload = InquiryWithIncludes;

export const createSpaceChangesRequested = makeAppEvent<CreateSpaceChangesRequestedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
