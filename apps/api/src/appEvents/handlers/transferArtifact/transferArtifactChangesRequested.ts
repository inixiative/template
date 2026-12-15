/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:inquiry
 */
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export type TransferArtifactChangesRequestedPayload = InquiryWithIncludes;

export const transferArtifactChangesRequested =
  makeAppEvent<TransferArtifactChangesRequestedPayload>({
    websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
  });
