/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  type PublicKeyCredentialCreationOptionsJSON,
  startRegistration,
} from '@simplewebauthn/browser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type MeTwoFactorPasskeyConfirmData, type MeTwoFactorResponse, sdk } from '@template/sdk';
import { BackupCodesRevealModal } from '@template/ui/components/auth/BackupCodesRevealModal';
import type { TotpSetupState } from '@template/ui/components/auth/TotpEnrollForm';
import { Badge } from '@template/ui/components/primitives/Badge';
import { Button } from '@template/ui/components/primitives/Button';
import {
  Card,
  CardContent,
  CardContentSkeleton,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives/Card';
import { FormErrorAlert } from '@template/ui/components/primitives/FormErrorAlert';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import { BackupCodesSection } from '@template/ui/components/settings/BackupCodesSection';
import { PasskeyListSection } from '@template/ui/components/settings/PasskeyListSection';
import { TotpSettingsSection } from '@template/ui/components/settings/TotpSettingsSection';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { twoFactorQueryOptions } from '@template/ui/lib/auth/twoFactorQueryOptions';
import { describeError } from '@template/ui/lib/describeError';
import { describeGuidance } from '@template/ui/lib/describeGuidance';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

const isCancelled = (error: unknown) =>
  error instanceof Error && (error.name === 'AbortError' || error.name === 'NotAllowedError');

const TWO_FACTOR_STATUS_BADGES = {
  enabled: { tone: 'primary', label: 'Enabled' },
  required: { tone: 'warning', label: 'Required' },
  off: { tone: 'muted', label: 'Off' },
} as const;

const twoFactorStatusKey = (status: { enabled: boolean; required: boolean }) => {
  if (status.enabled) return 'enabled';
  if (status.required) return 'required';
  return 'off';
};

type TwoFactorSettingsProps = {
  status: MeTwoFactorResponse['data'];
  onBackupCodes: (codes: string[]) => void;
  onEnrolled?: () => void;
};

const TwoFactorSettings = ({ status, onBackupCodes, onEnrolled }: TwoFactorSettingsProps) => {
  const queryClient = useQueryClient();
  const applyUpgradedJwt = useAppStore((state) => state.auth.applyUpgradedJwt);

  const [currentPassword, setCurrentPassword] = useState('');
  const [totpSetup, setTotpSetup] = useState<TotpSetupState | null>(null);

  const refreshStatus = () =>
    queryClient.invalidateQueries({ queryKey: twoFactorQueryOptions.queryKey });
  const needsPassword = !status.enabled && status.hasPassword;

  const actionMutation = useMutation({
    meta: { skipErrorToast: true },
    mutationFn: (fn: () => Promise<void>) => fn(),
  });

  const errorMessage =
    actionMutation.error && !isCancelled(actionMutation.error)
      ? (() => {
          const described = describeError(actionMutation.error, 'Two-factor update failed');
          return described.detail || described.message;
        })()
      : null;
  const guidanceAction = describeGuidance(actionMutation.error)?.action;

  const finishEnrollment = async (
    jwt: { token: string; expiresAt: string } | undefined,
    backupCodes: string[] | null | undefined,
  ) => {
    applyUpgradedJwt(jwt, !onEnrolled);
    await refreshStatus();
    if (backupCodes?.length) {
      onBackupCodes(backupCodes);
      return;
    }
    onEnrolled?.();
  };

  const handleStartTotp = () =>
    actionMutation.mutate(async () => {
      const res = await apiMutation(sdk.me.twoFactorTotpStart)({
        body: needsPassword ? { currentPassword } : {},
      });
      setTotpSetup({ secret: res.data.secret, otpauthUri: res.data.otpauthUri });
      setCurrentPassword('');
    });

  const handleConfirmTotp = async (code: string) => {
    const res = await apiMutation(sdk.me.twoFactorTotpConfirm)({ body: { code } });
    setTotpSetup(null);
    await finishEnrollment(res.data.jwt, res.data.backupCodes);
  };

  const handleAddPasskey = (name: string) =>
    actionMutation.mutateAsync(async () => {
      const optsRes = await apiMutation(sdk.me.twoFactorPasskeyOptions)({
        body: needsPassword ? { currentPassword } : {},
      });
      const response = await startRegistration({
        optionsJSON: optsRes.data.options as unknown as PublicKeyCredentialCreationOptionsJSON,
      });
      const res = await apiMutation(sdk.me.twoFactorPasskeyConfirm)({
        body: {
          name,
          response: response as unknown as MeTwoFactorPasskeyConfirmData['body']['response'],
        },
      });
      setCurrentPassword('');
      await finishEnrollment(res.data.jwt, res.data.backupCodes);
    });

  return (
    <div className="space-y-4">
      {errorMessage && (
        <FormErrorAlert
          message={errorMessage}
          action={
            guidanceAction && (
              <Button type="button" size="sm" variant="outline" onClick={guidanceAction.onClick}>
                {guidanceAction.label}
              </Button>
            )
          }
        />
      )}
      {needsPassword && (
        <div className="space-y-2 rounded-md border bg-muted/30 p-3">
          <Label htmlFor="two-factor-current-password">
            Current password (required for initial setup)
          </Label>
          <Input
            id="two-factor-current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={actionMutation.isPending}
          />
        </div>
      )}
      <TotpSettingsSection
        totpEnabled={status.totpEnabled}
        canDisableTotp={!status.required || status.passkeys.length > 0}
        totpSetup={totpSetup}
        isBusy={actionMutation.isPending}
        onStart={handleStartTotp}
        onConfirm={handleConfirmTotp}
        onCancelSetup={() => setTotpSetup(null)}
        onDisable={() =>
          actionMutation.mutate(async () => {
            await apiMutation(sdk.me.twoFactorTotpDisable)();
            await refreshStatus();
          })
        }
      />
      <PasskeyListSection
        passkeys={status.passkeys}
        canDeleteLastPasskey={!status.required || status.totpEnabled}
        isBusy={actionMutation.isPending}
        onAdd={handleAddPasskey}
        onRename={(passkeyId, name) =>
          actionMutation.mutateAsync(async () => {
            await apiMutation(sdk.me.twoFactorPasskeyRename)({ body: { passkeyId, name } });
            await refreshStatus();
          })
        }
        onDelete={(passkeyId) =>
          actionMutation.mutateAsync(async () => {
            await apiMutation(sdk.me.twoFactorPasskeyDelete)({ body: { passkeyId } });
            await refreshStatus();
          })
        }
      />
      <BackupCodesSection
        remaining={status.backupCodesRemaining}
        enabled={status.enabled}
        isBusy={actionMutation.isPending}
        onRegenerate={() =>
          actionMutation.mutateAsync(async () => {
            const res = await apiMutation(sdk.me.twoFactorBackupCodesRegenerate)();
            if (res.data.backupCodes.length) onBackupCodes(res.data.backupCodes);
            await refreshStatus();
          })
        }
      />
    </div>
  );
};

export const TwoFactorSecurityCard = ({ onEnrolled }: { onEnrolled?: () => void } = {}) => {
  const [revealedCodes, setRevealedCodes] = useState<string[] | null>(null);
  const status = useLoadedData(twoFactorQueryOptions)?.data;
  const statusBadge = status && TWO_FACTOR_STATUS_BADGES[twoFactorStatusKey(status)];

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Two-factor authentication</CardTitle>
              <CardDescription>
                Protect your account with passkeys and an authenticator app.
              </CardDescription>
            </div>
            {statusBadge && <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>}
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton query={twoFactorQueryOptions}>
            {(twoFactor) =>
              twoFactor?.data ? (
                <TwoFactorSettings
                  status={twoFactor.data}
                  onBackupCodes={setRevealedCodes}
                  onEnrolled={onEnrolled}
                />
              ) : (
                <CardContentSkeleton />
              )
            }
          </Skeleton>
        </CardContent>
      </Card>
      {revealedCodes && (
        <BackupCodesRevealModal
          codes={revealedCodes}
          onDismiss={() => {
            setRevealedCodes(null);
            onEnrolled?.();
          }}
        />
      )}
    </>
  );
};
