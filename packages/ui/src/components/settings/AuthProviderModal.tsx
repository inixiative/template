/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { OrganizationCreateAuthProviderData } from '@template/sdk';
import { Button, Input, Label, Modal } from '@template/ui/components';
import { memo, useState } from 'react';

type AuthProviderFormData = Omit<OrganizationCreateAuthProviderData['body'], 'config'>;

type AuthProviderModalProps = {
  onClose: () => void;
  onSubmit: (data: AuthProviderFormData) => void;
  provider?: Omit<AuthProviderFormData, 'secrets'>;
  isSaving: boolean;
};

const submitButtonLabel = (isSaving: boolean, isEditing: boolean) => {
  if (isSaving) return 'Saving...';
  if (isEditing) return 'Update';
  return 'Add Provider';
};

export const AuthProviderModal = memo(
  ({ onClose, onSubmit, provider, isSaving }: AuthProviderModalProps) => {
    const [type, setType] = useState<'EMAIL' | 'OAUTH' | 'SAML'>(provider?.type || 'OAUTH');
    const [providerName, setProviderName] = useState(provider?.provider || '');
    const [displayName, setDisplayName] = useState(provider?.name || '');
    const [clientId, setClientId] = useState('');
    const [clientSecret, setClientSecret] = useState('');
    const isSettingCredentials = type === 'OAUTH' && Boolean(!provider || clientId || clientSecret);
    const isMissingCredential = isSettingCredentials && !(clientId && clientSecret);
    const credentialPlaceholder = provider ? 'Leave blank to keep the current one' : undefined;

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();

      onSubmit({
        type,
        provider: providerName.toLowerCase(),
        name: displayName,
        secrets: isSettingCredentials ? { clientId, clientSecret } : {},
      });
    };

    return (
      <Modal
        isOpen
        onClose={onClose}
        isSaving={isSaving}
        title={provider ? 'Edit Auth Provider' : 'Add Auth Provider'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="provider-type">Type</Label>
            <select
              id="provider-type"
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              disabled={!!provider}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="OAUTH">OAuth</option>
              <option value="SAML">SAML/SSO</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="provider-name">Provider</Label>
            <Input
              id="provider-name"
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              placeholder="google, github, okta"
              disabled={!!provider}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="display-name">Display Name</Label>
            <Input
              id="display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Google OAuth"
              autoFocus
            />
          </div>

          {type === 'OAUTH' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="client-id">Client ID</Label>
                <Input
                  id="client-id"
                  placeholder={credentialPlaceholder}
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-secret">Client Secret</Label>
                <Input
                  id="client-secret"
                  type="password"
                  placeholder={credentialPlaceholder}
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!providerName || !displayName || isMissingCredential || isSaving}
            >
              {submitButtonLabel(isSaving, Boolean(provider))}
            </Button>
          </div>
        </form>
      </Modal>
    );
  },
);
