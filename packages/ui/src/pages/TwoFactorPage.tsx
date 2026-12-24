/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { AuthCard } from '@template/ui/components/auth/AuthCard';
import { AuthPageShell } from '@template/ui/components/auth/AuthPageShell';
import { TwoFactorVerifyForm } from '@template/ui/components/auth/TwoFactorVerifyForm';
import { Button } from '@template/ui/components/primitives/Button';
import { TwoFactorSecurityCard } from '@template/ui/components/settings';
import { ErrorCard } from '@template/ui/components/utility/ErrorCard';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { twoFactorQueryOptions } from '@template/ui/lib/auth/twoFactorQueryOptions';
import { redirectAfterTwoFactor } from '@template/ui/lib/routeRedirect';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

export const TwoFactorPage = () => {
  const queryClient = useQueryClient();
  const applyUpgradedJwt = useAppStore((state) => state.auth.applyUpgradedJwt);
  const refreshMe = useAppStore((state) => state.auth.refreshMe);
  const logout = useAppStore((state) => state.auth.logout);
  const search = useSearch({ strict: false }) as { redirectTo?: string; mode?: string };
  // why: refreshing the profile clears the action before the next page is ready
  const [openedForAction] = useState(() => useAppStore.getState().auth.twoFactorAction);

  const isEnroll = openedForAction === 'enroll';
  const isReverify = !openedForAction && search.mode === 'reverify';

  const navigateBack = () => {
    redirectAfterTwoFactor(useAppStore.getState, search.redirectTo);
  };

  const returnMutation = useMutation({
    meta: { skipErrorToast: true },
    mutationFn: refreshMe,
    onSuccess: () => {
      void queryClient.invalidateQueries();
      navigateBack();
    },
  });

  const renderTwoFactorStep = () => {
    if (returnMutation.isError)
      return <ErrorCard error={returnMutation.error} reset={() => returnMutation.mutate()} />;
    if (isEnroll) return <TwoFactorSecurityCard onEnrolled={() => returnMutation.mutate()} />;
    return (
      <Skeleton query={twoFactorQueryOptions}>
        {(twoFactor) => (
          <AuthCard
            title="Two-factor verification"
            description="Confirm your identity with a passkey, authenticator app, or backup code."
          >
            <TwoFactorVerifyForm
              methods={twoFactor?.data?.methods ?? []}
              onVerified={(jwt) => {
                applyUpgradedJwt(jwt, false);
                returnMutation.mutate();
              }}
              submitLabel="Verify and continue"
            />
          </AuthCard>
        )}
      </Skeleton>
    );
  };

  return (
    <AuthPageShell
      isWide={isEnroll}
      subtitle={
        isEnroll
          ? 'Set up two-factor authentication before continuing'
          : 'Verify your identity to continue to your account'
      }
    >
      <div inert={returnMutation.isPending || returnMutation.isSuccess}>
        {renderTwoFactorStep()}
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        {isReverify && (
          <Button type="button" variant="ghost" size="sm" onClick={navigateBack}>
            Cancel
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={() => void logout()}>
          Sign out
        </Button>
      </div>
    </AuthPageShell>
  );
};
