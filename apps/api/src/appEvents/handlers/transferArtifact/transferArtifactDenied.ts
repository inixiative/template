/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type TransferArtifactDeniedPayload = InquiryWithIncludes;

export const transferArtifactDenied = makeAppEvent<TransferArtifactDeniedPayload>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});
