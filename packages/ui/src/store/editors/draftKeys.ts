/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import { EDITOR_DRAFT } from '@template/ui/store/editors/editorKey';
import type { EditorKeyOf } from '@template/ui/store/editors/registry';

export const integrationDraftKey = (
  ownerKey: string,
  provider: IntegrationProvider | null,
  fixedFamilyId?: string,
): EditorKeyOf<'integration'> => ({
  ownerKey,
  id: EDITOR_DRAFT,
  discriminator: {
    provider,
    integrationFamilyId: fixedFamilyId || undefined,
  },
});

export const inviteUserDraftKey = (ownerKey: string): EditorKeyOf<'inquiry'> => ({
  ownerKey,
  id: EDITOR_DRAFT,
  party: 'source',
  discriminator: { type: 'inviteOrganizationUser' },
});

export const inquiryResolutionKey = (
  ownerKey: string,
  inquiry: { id: string; updatedAt: string },
): EditorKeyOf<'inquiryResolution'> => ({
  ownerKey,
  id: inquiry.id,
  party: 'target',
  discriminator: { updatedAt: inquiry.updatedAt },
});
