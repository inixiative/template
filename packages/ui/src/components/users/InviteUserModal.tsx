/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { EditorControls, Input, Label, Modal, Select } from '@template/ui/components';
import { useEditor } from '@template/ui/hooks/useEditor';
import { tenantContextToKey } from '@template/ui/lib/tenantContext';
import {
  type EditorKeyOf,
  editorEmptyDraft,
  inviteUserDraftKey,
  useAppStore,
} from '@template/ui/store';
import { memo, useMemo } from 'react';

type InviteUserModalProps = {
  draftKey?: EditorKeyOf<'inquiry'>;
  onClose: () => void;
  onSubmit: (email: string, role: string) => void;
  isSaving: boolean;
  title?: string;
  roles?: string[];
};

export const InviteUserModal = memo(
  ({
    draftKey,
    onClose,
    onSubmit,
    isSaving,
    title = 'Invite User',
    roles = ['member', 'admin', 'owner'],
  }: InviteUserModalProps) => {
    const authUserId = useAppStore((state) => state.auth.user?.id ?? null);
    const context = useAppStore((state) => state.tenant.context);
    const defaultRole = roles.includes('member') ? 'member' : (roles[0] ?? 'member');
    const resolvedKey = draftKey ?? inviteUserDraftKey(tenantContextToKey(context, authUserId));
    const baseline = useMemo(
      () =>
        editorEmptyDraft('inquiry', 'inviteOrganizationUser', {
          content: { role: defaultRole },
        }),
      [defaultRole],
    );
    const editor = useEditor('inquiry', resolvedKey, baseline);

    const email = editor.value.targetEmail ?? '';
    const rawRole = ((editor.value.content ?? {}) as { role?: string }).role;
    const role = rawRole && roles.includes(rawRole) ? rawRole : defaultRole;
    const roleOptions = useMemo(
      () => roles.map((roleOption) => ({ value: roleOption, label: roleOption })),
      [roles],
    );

    const handleSubmit = (event: React.FormEvent) => {
      event.preventDefault();
      if (email.trim()) {
        onSubmit(email, role);
      }
    };

    return (
      <Modal isOpen onClose={onClose} isSaving={isSaving} title={title}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="user-email">Email Address</Label>
            <Input
              id="user-email"
              type="email"
              placeholder="user@example.com"
              autoFocus
              {...editor.textField('targetEmail')}
            />
            <p className="text-xs text-muted-foreground">
              An invitation will be sent to this email address
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="user-role">Role</Label>
            <Select
              id="user-role"
              value={role}
              onChange={(next) => editor.update({ content: { role: next } }, { commit: true })}
              options={roleOptions}
            />
          </div>

          <EditorControls
            editor={editor}
            showReset={false}
            submitLabel="Send Invitation"
            submittingLabel="Sending…"
            isPending={isSaving}
            canSave={Boolean(email.trim())}
            onCancel={onClose}
            className="pt-4"
          />
        </form>
      </Modal>
    );
  },
);
