export {
  inquiryResolutionKey,
  integrationDraftKey,
  inviteUserDraftKey,
} from '@template/ui/store/editors/draftKeys';
export {
  EDITOR_FIELD,
  type EditorFieldBrand,
  isEditorField,
} from '@template/ui/store/editors/editorField';
export {
  EDITOR_DRAFT,
  type EditorDiscriminator,
  type EditorKey,
  editorKey,
} from '@template/ui/store/editors/editorKey';
export {
  defaultDraftOf,
  EDITOR_REGISTRY,
  type EditorDraftInputOf,
  type EditorDraftOf,
  type EditorHasDefaultDraft,
  type EditorKeyOf,
  type EditorName,
  type EditorPartyOf,
  type EditorRequiresParty,
  editorDefaultDraft,
  editorEmptyDraft,
} from '@template/ui/store/editors/registry';

import { createAuthSlice } from '@template/ui/store/slices/auth';
import { createEditorsSlice } from '@template/ui/store/slices/editors';
import { createNavigationSlice } from '@template/ui/store/slices/navigation';
import { createPermissionsSlice } from '@template/ui/store/slices/permissions';
import { createQueryClientAndWebsocketSlice } from '@template/ui/store/slices/queryClientAndWebsocket';
import { createTenantSlice } from '@template/ui/store/slices/tenant';
import { createUISlice } from '@template/ui/store/slices/ui';
import type { AppStore } from '@template/ui/store/types';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

export const useAppStore = create<AppStore>()(
  devtools(
    (...a) => ({
      ...createQueryClientAndWebsocketSlice(...a),
      ...createAuthSlice(...a),
      ...createEditorsSlice(...a),
      ...createNavigationSlice(...a),
      ...createPermissionsSlice(...a),
      ...createTenantSlice(...a),
      ...createUISlice(...a),
    }),
    { name: 'SharedAppStore' },
  ),
);
