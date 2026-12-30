/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { Role } from '@template/db/generated/client/enums';
import type { MeCreateTokenData } from '@template/sdk';
import { EditorControls, ExpirySelect, Input, Label, Modal, Select } from '@template/ui/components';
import { useEditor } from '@template/ui/hooks/useEditor';
import { enumToSelectOptions } from '@template/ui/lib/enumOptions';
import { tokenExpiryPresets } from '@template/ui/lib/tokens/tokenExpiry';
import { EDITOR_DRAFT } from '@template/ui/store';
import { memo } from 'react';

type CreateTokenFormData = Pick<MeCreateTokenData['body'], 'name' | 'role' | 'expiresAt'>;

const tokenRoleOptions = enumToSelectOptions<Role>(Role);

type CreateTokenModalProps = {
  ownerKey: string;
  onClose: () => void;
  onSubmit: (data: CreateTokenFormData) => void;
  isSaving: boolean;
  title?: string;
};

export const CreateTokenModal = memo(
  ({
    ownerKey,
    onClose,
    onSubmit,
    isSaving,
    title = 'Create API Token',
  }: CreateTokenModalProps) => {
    const editor = useEditor('token', { ownerKey, id: EDITOR_DRAFT });
    const role = editor.value.role ?? Role.owner;

    const handleSubmit = (event: React.FormEvent) => {
      event.preventDefault();
      if (editor.value.name.trim()) {
        onSubmit({
          name: editor.value.name,
          role,
          expiresAt: editor.value.expiresAt ?? null,
        });
      }
    };

    return (
      <Modal isOpen onClose={onClose} isSaving={isSaving} title={title}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="token-name">Token Name</Label>
            <Input
              id="token-name"
              placeholder="My API Token"
              autoFocus
              {...editor.textField('name')}
            />
            <p className="text-xs text-muted-foreground">
              A descriptive name to help you identify this token
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="token-role">Role</Label>
            <Select
              id="token-role"
              value={role}
              onChange={(next) => editor.update({ role: next }, { commit: true })}
              options={tokenRoleOptions}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="token-expiry">Expires</Label>
            <ExpirySelect
              id="token-expiry"
              presets={tokenExpiryPresets}
              {...editor.valueField('expiresAt', { commit: true })}
            />
          </div>

          <EditorControls
            editor={editor}
            showReset={false}
            submitLabel="Create Token"
            submittingLabel="Creating…"
            isPending={isSaving}
            canSave={Boolean(editor.value.name.trim())}
            onCancel={onClose}
            className="pt-4"
          />
        </form>
      </Modal>
    );
  },
);
