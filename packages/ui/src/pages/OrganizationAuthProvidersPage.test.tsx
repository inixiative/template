/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { OrganizationReadAuthProviderResponse } from '@template/sdk';
import { OrganizationAuthProvidersPage } from '@template/ui/pages/OrganizationAuthProvidersPage';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const setup = async () => {
  const actor = await buildActorInOrganization();
  const github = await actor.buildOrganizationAuthProvider('Business login', 'github');
  const google = await actor.buildOrganizationAuthProvider('Google login', 'google');
  const rows = [github];
  const listPath = `/api/v1/organization/${actor.organizationId}/authProvider`;
  const providerPath = `/api/v1/authProvider/${github.id}`;
  const sentBodies: unknown[] = [];
  const withProvidersPage = (run: PageRun) =>
    withPage(
      <OrganizationAuthProvidersPage />,
      {
        actor,
        path: `/settings/authProviders?org=${actor.organizationId}`,
        routes: {
          [`GET ${listPath}`]: () =>
            jsonResponse<OrganizationReadAuthProviderResponse>({
              data: { organization: rows, platform: [] },
            }),
          [`POST ${listPath}s`]: async (request) => {
            sentBodies.push(await request.json());
            rows.push(google);
            return Response.json({ data: google }, { status: 201 });
          },
          [`PATCH ${providerPath}`]: async (request) => {
            sentBodies.push(await request.json());
            github.name = 'Renamed login';
            return Response.json({ data: github });
          },
          [`DELETE ${providerPath}`]: () => {
            rows.splice(0);
            return new Response(null, { status: 204 });
          },
        },
      },
      run,
    );
  return { sentBodies, withProvidersPage };
};

const typeInto = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test('shows the current organization’s auth providers', async () => {
  const { withProvidersPage } = await setup();
  await withProvidersPage(async () => {
    expect(await screen.findByText('Business login')).toBeDefined();
    expect(screen.getByText('github')).toBeDefined();
  });
});

test('adds a provider and closes the form once it is saved', async () => {
  const { sentBodies, withProvidersPage } = await setup();
  await withProvidersPage(async () => {
    await screen.findByText('Business login');
    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
    typeInto('Provider', 'Google');
    typeInto('Display Name', 'Google login');
    typeInto('Client ID', 'client');
    expect(screen.getByRole('button', { name: 'Add Provider' })).toHaveProperty('disabled', true);
    typeInto('Client Secret', 'secret');
    fireEvent.click(screen.getByRole('button', { name: 'Add Provider' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Google login')).toBeDefined();
    expect(sentBodies).toEqual([
      {
        type: 'OAUTH',
        provider: 'google',
        name: 'Google login',
        config: {},
        secrets: { clientId: 'client', clientSecret: 'secret' },
      },
    ]);
  });
});

test('a client ID typed before switching to SAML does not block the save', async () => {
  const { sentBodies, withProvidersPage } = await setup();
  await withProvidersPage(async () => {
    await screen.findByText('Business login');
    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
    typeInto('Provider', 'Google');
    typeInto('Display Name', 'Google login');
    expect(screen.getByRole('button', { name: 'Add Provider' })).toHaveProperty('disabled', true);
    typeInto('Client ID', 'client');
    typeInto('Type', 'SAML');
    fireEvent.click(screen.getByRole('button', { name: 'Add Provider' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentBodies).toEqual([
      { type: 'SAML', provider: 'google', name: 'Google login', config: {}, secrets: {} },
    ]);
  });
});

test('renaming a provider sends neither blank credentials nor a blank config', async () => {
  const { sentBodies, withProvidersPage } = await setup();
  await withProvidersPage(async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Business login' }));
    expect(screen.getByLabelText<HTMLInputElement>('Display Name').value).toBe('Business login');
    typeInto('Display Name', 'Renamed login');
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Renamed login')).toBeDefined();
    expect(sentBodies).toEqual([
      { type: 'OAUTH', provider: 'github', name: 'Renamed login', secrets: {} },
    ]);
  });
});

test('deletes a provider', async () => {
  const { withProvidersPage } = await setup();
  await withProvidersPage(async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Business login' }));
    await answerConfirmation('Delete provider');
    await screen.findByText('No custom auth providers configured');
  });
});
