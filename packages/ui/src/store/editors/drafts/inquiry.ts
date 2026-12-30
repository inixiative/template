/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryEditorDraft } from '@template/ui/store/editors/registry';

const INQUIRY_EMPTY_DRAFTS: Record<InquiryEditorDraft['type'], () => InquiryEditorDraft> = {
  inviteOrganizationUser: () => ({
    type: 'inviteOrganizationUser',
    status: 'sent',
    targetModel: 'User',
    targetEmail: '',
    content: { role: 'member' },
  }),
  createSpace: () => ({
    type: 'createSpace',
    status: 'sent',
    targetModel: 'Organization',
    content: {},
  }),
  updateSpace: () => ({
    type: 'updateSpace',
    status: 'sent',
    targetModel: 'admin',
    content: { name: '', slug: '' },
  }),
  transferSpace: () => ({
    type: 'transferSpace',
    status: 'sent',
    targetModel: 'Organization',
    targetOrganizationSlug: '',
    content: {},
  }),
  transferArtifact: () => ({
    type: 'transferArtifact',
    status: 'sent',
    targetModel: 'Organization',
    content: {},
  }),
  changeEntitlements: () => ({
    type: 'changeEntitlements',
    status: 'sent',
    targetModel: 'Organization',
    content: { add: [], remove: [] },
  }),
};

export const emptyInquiryDraft = (type: InquiryEditorDraft['type']): InquiryEditorDraft =>
  INQUIRY_EMPTY_DRAFTS[type]();
