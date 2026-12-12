/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeCreateTokenData } from '@template/sdk';
import { Button, Input, Label, Modal, Select } from '@template/ui/components';
import { enumToSelectOptions, type SelectOption } from '@template/ui/lib/enumOptions';
import { memo, useState } from 'react';

type CreateTokenFormData = Pick<MeCreateTokenData['body'], 'name' | 'role' | 'expiresAt'>;
type TokenRole = NonNullable<CreateTokenFormData['role']>;

const tokenRoleValues = [
  'owner',
  'admin',
  'member',
  'viewer',
] as const satisfies readonly TokenRole[];
const tokenRoleOptions = enumToSelectOptions<TokenRole>(tokenRoleValues);

const tokenExpiryDays = { never: null, '1': 1, '7': 7, '30': 30, '90': 90 } as const;
type TokenExpiry = keyof typeof tokenExpiryDays;
const tokenExpiryOptions: SelectOption<TokenExpiry>[] = [
  { value: 'never', label: 'Never' },
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];

const DAY_MS = 86_400_000;
const expiresAtForExpiry = (expiry: TokenExpiry): string | undefined => {
  const days = tokenExpiryDays[expiry];
  return days === null ? undefined : new Date(Date.now() + days * DAY_MS).toISOString();
};

type CreateTokenModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateTokenFormData) => void;
  title?: string;
};

export const CreateTokenModal = memo(
  ({ isOpen, onClose, onSubmit, title = 'Create API Token' }: CreateTokenModalProps) => {
    const [name, setName] = useState('');
    const [role, setRole] = useState<TokenRole>(tokenRoleValues[0]);
    const [expiry, setExpiry] = useState<TokenExpiry>('never');

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (name.trim()) {
        onSubmit({ name: name.trim(), role, expiresAt: expiresAtForExpiry(expiry) });
        setName('');
        setRole(tokenRoleValues[0]);
        setExpiry('never');
        onClose();
      }
    };

    return (
      <Modal isOpen={isOpen} onClose={onClose} title={title}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="token-name">Token Name</Label>
            <Input
              id="token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My API Token"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              A descriptive name to help you identify this token
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="token-role">Role</Label>
            <Select id="token-role" value={role} onChange={setRole} options={tokenRoleOptions} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="token-expiry">Expires</Label>
            <Select
              id="token-expiry"
              value={expiry}
              onChange={setExpiry}
              options={tokenExpiryOptions}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Create Token
            </Button>
          </div>
        </form>
      </Modal>
    );
  },
);
