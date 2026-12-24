/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { OrganizationReadManyUsersResponse } from '@template/sdk';
import { LoginForm } from '@template/ui/components/auth/LoginForm';
import { OrganizationsPage } from '@template/ui/pages/OrganizationsPage';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { ProjectDetailPage } from '@template/ui/pages/ProjectDetailPage';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const serverDown = () => Response.json({ message: 'Server down' }, { status: 500 });

test('a failed member list keeps the page around it, and Try again loads it', async () => {
  const actor = await buildActorInOrganization();
  const member = await actor.buildOrganizationMember('Mallory Member');
  let isFailing = true;
  await withPage(
    <OrganizationUsersPage organizationId={actor.organizationId} />,
    {
      actor,
      path: `/users/members?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organization/${actor.organizationId}/users`]: () =>
          isFailing
            ? serverDown()
            : jsonResponse<OrganizationReadManyUsersResponse>(
                paginatedBody([member], { pageSize: 10 }),
              ),
      },
    },
    async () => {
      const retry = await screen.findByRole('button', { name: 'Try again' });
      screen.getByText('Server down');
      screen.getByRole('button', { name: /Invite member/ });
      isFailing = false;
      fireEvent.click(retry);
      await screen.findByText('Mallory Member');
    },
  );
});

test('a project that fails to load keeps its Back button', async () => {
  let wentBack = false;
  await withPage(
    <ProjectDetailPage
      projectId="project-1"
      onNavigateBack={() => {
        wentBack = true;
      }}
    />,
    {
      actor: await buildActor(),
      path: '/projects/project-1/settings',
      routes: { 'GET /api/v1/project/project-1': serverDown },
    },
    async () => {
      await screen.findByRole('alert');
      fireEvent.click(screen.getByRole('button', { name: /Back/ }));
      expect(wentBack).toBe(true);
    },
  );
});

test('the login form still takes an email and password when sign-in providers fail', async () => {
  await withPage(
    <LoginForm onForgotPasswordClick={() => {}} />,
    {
      actor: await buildActor(),
      path: '/login',
      routes: { 'GET /api/v1/authProvider': serverDown },
    },
    async () => {
      await screen.findByText(/You can still log in with email and password/, undefined, {
        timeout: 8000,
      });
      expect(screen.getByLabelText<HTMLInputElement>('Password').disabled).toBe(false);
    },
  );
});

test('a failed slug check leaves the dialog open with what was typed', async () => {
  let checks = 0;
  await withPage(
    <OrganizationsPage />,
    {
      actor: await buildActor(),
      path: '/organizations',
      routes: {
        'GET /api/v1/me/organizations': () => Response.json(paginatedBody([], { pageSize: 10 })),
        'GET /api/v1/organization/new-organization': () => {
          checks++;
          return serverDown();
        },
      },
    },
    async ({ queryClient }) => {
      fireEvent.click(await screen.findByRole('button', { name: /Create organization/i }));
      const nameInput = await screen.findByLabelText<HTMLInputElement>('Organization Name');
      fireEvent.change(nameInput, { target: { value: 'New Organization' } });
      await waitFor(() => expect(checks).toBe(1), { timeout: 3000 });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(screen.getByLabelText<HTMLInputElement>('Organization Name')).toBe(nameInput);
      expect(nameInput.value).toBe('New Organization');
    },
  );
});
