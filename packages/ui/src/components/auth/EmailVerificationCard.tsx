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
  const [hasRequestedResend, setHasRequestedResend] = useState(false);

  const resendVerification = async () => {
    setIsRequesting(true);
    setError(undefined);
    setHasRequestedResend(false);
    try {
      await useAppStore.getState().auth.sendVerificationEmail(email);
      setHasRequestedResend(true);
    } catch (err) {
      setError(describeError(err, 'Could not request a verification email. Please try again.'));
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <AuthCard title={title} description={description} descriptionRole="status">
      <div className="space-y-3">
        {error && <FormErrorAlert message={error.message} detail={error.detail} />}
        {hasRequestedResend && <p role="status">Verification email requested.</p>}
        <Button type="button" className="w-full" onClick={onLoginClick}>
          Back to log in
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isRequesting}
          onClick={resendVerification}
        >
          {isRequesting ? 'Requesting…' : 'Resend verification email'}
        </Button>
      </div>
    </AuthCard>
  );
};
