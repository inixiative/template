/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, mock, test } from 'bun:test';
import type { AuthProviderReadManyResponse } from '@template/sdk';
import { LoginForm } from '@template/ui/components/auth/LoginForm';
import { buildActor } from '@template/ui/test/buildActor';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';

test('a refused Google login says how to get in instead', async () => {
  await withPage(
    <LoginForm onSignUpClick={mock(() => {})} onForgotPasswordClick={mock(() => {})} />,
    {
      actor: await buildActor(),
      path: '/login?error=account_not_linked',
      routes: {
        'GET /api/v1/authProvider': () => jsonResponse<AuthProviderReadManyResponse>({ data: [] }),
      },
    },
    async () => {
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('Choose “Forgot password?” and we’ll email you a link');
      expect(alert.textContent).not.toContain('account_not_linked');
      screen.getByRole('button', { name: 'Forgot password?' });
    },
  );
});
