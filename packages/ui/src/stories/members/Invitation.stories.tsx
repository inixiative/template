/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { Button } from '@template/ui/components/primitives/Button';
import { InviteUserModal } from '@template/ui/components/users/InviteUserModal';
import { useState } from 'react';

export const Members = () => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  return (
    <section
      aria-label="Member invitation"
      className="mx-auto grid max-w-xl gap-6 bg-background p-6 text-foreground"
    >
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Members</h1>
        <p className="text-sm text-muted-foreground">
          Send Invitation holds the form in its saving state. Reload to reset. No email is sent.
        </p>
      </div>
      <Button className="justify-self-start" type="button" onClick={() => setOpen(true)}>
        Invite member
      </Button>
      {open && (
        <InviteUserModal
          title="Invite User to Organization"
          roles={['member', 'viewer']}
          isSaving={saving}
          onClose={() => setOpen(false)}
          onSubmit={() => setSaving(true)}
        />
      )}
    </section>
  );
};
