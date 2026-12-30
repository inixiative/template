/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryResolutionEditorDraft } from '@template/ui/store/editors/registry';

export type InquiryResolutionDraftInput = {
  expectedUpdatedAt: string | null;
  status?: InquiryResolutionEditorDraft['status'];
};

export const emptyInquiryResolutionDraft = ({
  expectedUpdatedAt,
  status = 'approved',
}: InquiryResolutionDraftInput): InquiryResolutionEditorDraft => ({
  expectedUpdatedAt,
  status,
});
