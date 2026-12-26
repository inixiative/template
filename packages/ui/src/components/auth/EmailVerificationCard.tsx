/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { AuthCard } from '@template/ui/components/auth/AuthCard';
import { Button } from '@template/ui/components/primitives/Button';
import { FormErrorAlert } from '@template/ui/components/primitives/FormErrorAlert';
import { type DescribedError, describeError } from '@template/ui/lib/describeError';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

export type EmailVerificationCardProps = {
  title: string;
  email: string;
  description: string;
  onLoginClick: () => void;
};

export const EmailVerificationCard = ({
  title,
  email,
  description,
  onLoginClick,
}: EmailVerificationCardProps) => {
  const [error, setError] = useState<DescribedError>();
  const [isRequesting, setIsRequesting] = useState(false);
  const [hasRequestedNewLink, setHasRequestedNewLink] = useState(false);

  const requestNewLink = async () => {
    setIsRequesting(true);
    setError(undefined);
    setHasRequestedNewLink(false);
    try {
      await useAppStore.getState().auth.requestPasswordReset(email);
      setHasRequestedNewLink(true);
    } catch (err) {
      setError(describeError(err, 'Could not send a new link. Please try again.'));
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <AuthCard title={title} description={description} descriptionRole="status">
      <div className="space-y-3">
        {error && <FormErrorAlert message={error.message} detail={error.detail} />}
        {hasRequestedNewLink && (
          <p role="status">
            If {email} has an account, a new link is on its way. Use it to choose your password.
          </p>
        )}
        <Button type="button" className="w-full" onClick={onLoginClick}>
          Back to log in
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isRequesting}
          onClick={requestNewLink}
        >
          {isRequesting ? 'Sending…' : 'Send a new link'}
        </Button>
      </div>
    </AuthCard>
  );
};
