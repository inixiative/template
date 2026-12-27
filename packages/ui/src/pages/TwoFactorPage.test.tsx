/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, mock, test } from 'bun:test';
import type {
  MeReadResponse,
  MeTwoFactorResponse,
  MeTwoFactorTotpConfirmResponse,
  MeTwoFactorTotpStartResponse,
  MeTwoFactorVerifyResponse,
} from '@template/sdk';
import { TwoFactorPage } from '@template/ui/pages/TwoFactorPage';
import { useAppStore } from '@template/ui/store';
import { buildActor } from '@template/ui/test/buildActor';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

const jwt = {
  token: 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJuZXcifQ.bmV3',
  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
};

const withTwoFactorPage = async (
  twoFactorAction: 'enroll' | 'verify',
  run: (controls: {
    navigate: ReturnType<typeof mock>;
    failProfile: () => void;
    restoreProfile: () => void;
    holdProfile: () => () => Promise<void>;
  }) => Promise<void>,
) => {
  const actor = await buildActor();
  const status: MeTwoFactorResponse['data'] = {
    enabled: twoFactorAction === 'verify',
    required: true,
    totpEnabled: twoFactorAction === 'verify',
    backupCodesRemaining: 0,
    hasPassword: false,
    methods: ['totp'],
    passkeys: [],
  };
  let isPending = true;
  let isProfileFailing = false;
  let profileHeld: Promise<void> | undefined;
  await withPage(
    <TwoFactorPage />,
    {
      actor,
      path: '/twoFactor?redirectTo=/projects',
      routes: {
        'GET /api/v1/me': async () => {
          await profileHeld;
          if (isProfileFailing) return Response.json({ message: 'Server down' }, { status: 500 });
          return jsonResponse<MeReadResponse>({
            data: { ...actor.me, twoFactorAction: isPending ? twoFactorAction : null },
          });
        },
        'GET /api/v1/me/twoFactor': () => jsonResponse<MeTwoFactorResponse>({ data: status }),
        'POST /api/v1/me/twoFactor/totp/start': () =>
          jsonResponse<MeTwoFactorTotpStartResponse>({
            data: {
              secret: 'SECRET',
              otpauthUri: 'otpauth://totp/a?secret=SECRET',
              issuer: 'Template',
              accountName: actor.me.email,
            },
          }),
        'POST /api/v1/me/twoFactor/totp/confirm': () => {
          isPending = false;
          return jsonResponse<MeTwoFactorTotpConfirmResponse>({
            data: { enabled: true, jwt, backupCodes: null },
          });
        },
        'POST /api/v1/me/twoFactor/verify': () => {
          isPending = false;
          return jsonResponse<MeTwoFactorVerifyResponse>({ data: { jwt } });
        },
      },
    },
    async () => {
      const navigate = mock(async () => {});
      useAppStore.getState().navigation.setNavigate(navigate);
      await run({
        navigate,
        failProfile: () => {
          isProfileFailing = true;
        },
        restoreProfile: () => {
          isProfileFailing = false;
        },
        holdProfile: () => {
          const { promise, resolve } = Promise.withResolvers<void>();
          profileHeld = promise;
          return () => act(async () => resolve());
        },
      });
    },
  );
};

const enterCode = async (label: string, submit: string) => {
  fireEvent.change(await screen.findByLabelText(label), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: submit }));
};

const enroll = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Set up app' }));
  await enterCode('6-digit code from your authenticator app', 'Confirm authenticator app');
};

const verify = () => enterCode('6-digit authenticator code', 'Verify and continue');

test('the enrolment card stays, inert, until the next page opens', async () => {
  await withTwoFactorPage('enroll', async ({ navigate, holdProfile }) => {
    const card = await screen.findByText('Two-factor authentication');
    const release = holdProfile();
    await enroll();
    await waitFor(() => expect(card.closest('[inert]')).not.toBeNull());
    expect(navigate).not.toHaveBeenCalled();

    await release();
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Two-factor authentication')).toBe(card);
    expect(card.closest('[inert]')).not.toBeNull();
    expect(screen.queryByText('Two-factor verification')).toBeNull();
  });
});

for (const [action, finish] of [
  ['enroll', enroll],
  ['verify', verify],
] as const)
  test(`after ${action}, a failed profile read is not a rejected code, and Try again continues`, async () => {
    await withTwoFactorPage(action, async ({ navigate, failProfile, restoreProfile }) => {
      failProfile();
      await finish();
      const retry = await screen.findByRole('button', { name: 'Try again' });
      screen.getByText('Server down');
      expect(screen.queryByRole('button', { name: 'Verify and continue' })).toBeNull();
      expect(navigate).not.toHaveBeenCalled();

      restoreProfile();
      fireEvent.click(retry);
      await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    });
  });
