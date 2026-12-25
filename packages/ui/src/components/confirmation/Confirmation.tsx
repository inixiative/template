/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { DialogDescription } from '@ariakit/react';
import { ConfirmationAnswerContext } from '@template/ui/components/confirmation/ConfirmationAnswerContext';
import { Button } from '@template/ui/components/primitives/Button';
import { Dialog } from '@template/ui/components/primitives/Dialog';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import { type FormEvent, type ReactNode, useContext, useState } from 'react';

export type ConfirmationProps = {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  variant?: 'default' | 'destructive';
  phrase?: string;
};

export const Confirmation = ({
  title,
  description,
  confirmLabel,
  variant = 'default',
  phrase = '',
}: ConfirmationProps) => {
  const answer = useContext(ConfirmationAnswerContext);
  const [typedPhrase, setTypedPhrase] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    answer(true);
  };

  return (
    <Dialog
      isOpen
      role="alertdialog"
      title={title}
      dismissOnBackdrop={false}
      onClose={() => answer(false)}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <DialogDescription render={<div />} className="text-sm text-muted-foreground">
          {description}
        </DialogDescription>
        {phrase && (
          <div className="space-y-2">
            <Label htmlFor="confirmation-phrase">
              Type <strong className="whitespace-pre-wrap">{phrase}</strong> to confirm
            </Label>
            <Input
              id="confirmation-phrase"
              autoFocus
              autoComplete="off"
              value={typedPhrase}
              onChange={(event) => setTypedPhrase(event.target.value)}
            />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" autoFocus={!phrase} onClick={() => answer(false)}>
            Cancel
          </Button>
          <Button type="submit" variant={variant} disabled={typedPhrase.trim() !== phrase.trim()}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
