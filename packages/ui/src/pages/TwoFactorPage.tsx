/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQueryClient } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { AuthCard } from '@template/ui/components/auth/AuthCard';
import { AuthPageShell } from '@template/ui/components/auth/AuthPageShell';
import { TwoFactorVerifyForm } from '@template/ui/components/auth/TwoFactorVerifyForm';
import { Button } from '@template/ui/components/primitives/Button';
import { TwoFactorSecurityCard } from '@template/ui/components/settings';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { twoFactorQuery } from '@template/ui/lib/auth/twoFactorQuery';
import { redirectAfterTwoFactor } from '@template/ui/lib/routeRedirect';
import { useAppStore } from '@template/ui/store';

export const TwoFactorPage = () => {
  const queryClient = useQueryClient();
  const twoFactorAction = useAppStore((state) => state.auth.twoFactorAction);
  const applyUpgradedJwt = useAppStore((state) => state.auth.applyUpgradedJwt);
  const setTwoFactorAction = useAppStore((state) => state.auth.setTwoFactorAction);
  const refreshMe = useAppStore((state) => state.auth.refreshMe);
  const logout = useAppStore((state) => state.auth.logout);
  const search = useSearch({ strict: false }) as { redirectTo?: string; mode?: string };

  const isEnroll = twoFactorAction === 'enroll';
  const isReverify = !twoFactorAction && search.mode === 'reverify';

  const navigateBack = () => {
    redirectAfterTwoFactor(useAppStore.getState, search.redirectTo);
  };

  const returnToOrigin = async () => {
    setTwoFactorAction(null);
    await refreshMe();
    void queryClient.invalidateQueries();
    navigateBack();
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
      {isEnroll ? (
        <TwoFactorSecurityCard onEnrolled={() => void returnToOrigin()} />
      ) : (
        <Skeleton query={twoFactorQuery}>
          {(twoFactor) => (
            <AuthCard
              title="Two-factor verification"
              description="Confirm your identity with a passkey, authenticator app, or backup code."
            >
              <TwoFactorVerifyForm
                methods={twoFactor?.data?.methods ?? []}
                onVerified={(jwt) => {
                  applyUpgradedJwt(jwt, false);
                  return returnToOrigin();
                }}
                submitLabel="Verify and continue"
              />
            </AuthCard>
          )}
        </Skeleton>
      )}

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
