/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Label } from '@template/ui/components/primitives';
import type { useOwnerBillingAccounts } from '@template/ui/hooks/useOwnerBillingAccounts';
import { useId, useState } from 'react';

export type CreateBillingAccountFormProps = Pick<
  ReturnType<typeof useOwnerBillingAccounts>,
  'create' | 'queryKey'
>;

export const CreateBillingAccountForm = ({ create, queryKey }: CreateBillingAccountFormProps) => {
  const queryClient = useQueryClient();
  const nameInputId = useId();
  const billingEmailInputId = useId();
  const [name, setName] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const body = { name: name.trim(), billingEmail: billingEmail.trim() };

  const createMutation = useMutation({
    mutationFn: () => create({ body }),
    onSuccess: () => {
      setName('');
      setBillingEmail('');
      return queryClient.invalidateQueries({ queryKey });
    },
  });

  return (
    <form
      className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        createMutation.mutate();
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={nameInputId}>Account name</Label>
        <Input
          id={nameInputId}
          placeholder="Primary billing"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={billingEmailInputId}>Billing email</Label>
        <Input
          id={billingEmailInputId}
          type="email"
          placeholder="billing@company.com"
          value={billingEmail}
          onChange={(event) => setBillingEmail(event.target.value)}
        />
      </div>
      <Button type="submit" disabled={createMutation.isPending || !body.name || !body.billingEmail}>
        Add account
      </Button>
    </form>
  );
};
