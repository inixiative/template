/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Button, Input, Label, Modal } from '@template/ui/components';
import { useState } from 'react';

type InviteUserFormProps = {
  onClose: () => void;
  onSubmit: (email: string, role: string) => void;
  isSaving: boolean;
  roles?: string[];
};

const InviteUserForm = ({
  onClose,
  onSubmit,
  isSaving,
  roles = ['member', 'admin', 'owner'],
}: InviteUserFormProps) => {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(roles[0] ?? 'member');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim()) onSubmit(email.trim(), role);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="user-email">Email Address</Label>
        <Input
          id="user-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="user@example.com"
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          An invitation will be sent to this email address
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="user-role">Role</Label>
        <select
          id="user-role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!email.trim() || isSaving}>
          Send Invitation
        </Button>
      </div>
    </form>
  );
};

type InviteUserModalProps = InviteUserFormProps & { isOpen: boolean; title?: string };

export const InviteUserModal = ({
  isOpen,
  title = 'Invite User',
  ...form
}: InviteUserModalProps) => (
  <Modal isOpen={isOpen} onClose={form.onClose} title={title}>
    <InviteUserForm {...form} />
  </Modal>
);
