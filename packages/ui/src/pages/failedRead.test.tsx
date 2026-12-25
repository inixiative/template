/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import { buildProjectIntegration } from '@template/db/test';
import type {
  MeReadManyIntegrationsResponse,
  OrganizationReadManyUsersResponse,
  ProjectReadManyProjectIntegrationsResponse,
  ProjectReadResponse,
  SettingInfoResponse,
} from '@template/sdk';
import { LoginForm } from '@template/ui/components/auth/LoginForm';
import { IntegrationsPage } from '@template/ui/pages/IntegrationsPage';
import { OrganizationsPage } from '@template/ui/pages/OrganizationsPage';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { ProjectDetailPage } from '@template/ui/pages/ProjectDetailPage';
import { TokensPage } from '@template/ui/pages/TokensPage';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildIntegrationSummaryRecord } from '@template/ui/test/buildIntegrationSummaryRecord';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';

const settingInfo = () =>
  jsonResponse<SettingInfoResponse>({ data: { guide: {}, types: { trees: {} } } });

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

test('the provider search keeps its text through loading, a failed list and a retry', async () => {
  let isFailing = true;
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await withPage(
    <IntegrationsPage />,
    {
      actor: await buildActor(),
      path: '/settings/integrations',
      routes: {
        'GET /api/v1/setting/info': settingInfo,
        'GET /api/v1/me/integrations': async () => {
          await held;
          return isFailing
            ? serverDown()
            : jsonResponse<MeReadManyIntegrationsResponse>(paginatedBody([], { pageSize: 1000 }));
        },
      },
    },
    async () => {
      const slack = await screen.findByText('Slack');
      expect(slack.closest('dt')?.closest('[data-skeleton]')).not.toBeNull();
      const search = () => screen.getByRole<HTMLInputElement>('searchbox');
      fireEvent.change(search(), { target: { value: 'sla' } });

      await act(async () => release());
      const retry = await screen.findByRole('button', { name: 'Try again' });
      isFailing = false;
      fireEvent.click(retry);
      await screen.findByText('Not connected');
      expect(search().value).toBe('sla');
      expect(screen.queryByText('Linear')).toBeNull();
    },
  );
});

test("a project's integrations: one owner's list may fail, but none is offered before the connected ones are known", async () => {
  const actor = await buildActorInOrganization('owner');
  const { organizationId } = actor;
  const [{ id: organizationUserId }] = actor.me.organizationUsers;
  const project = await buildProjectRecord('Rocket', {
    ownerModel: 'OrganizationUser',
    organizationId,
    userId: actor.me.id,
  });
  const drive = await buildIntegrationSummaryRecord({
    name: 'Drive',
    provider: 'drive',
    ownerModel: 'OrganizationUser',
    organizationId,
    userId: actor.me.id,
  });
  let isConnectedListFailing = true;
  await withPage(
    <ProjectDetailPage projectId={project.id} view="integrations" />,
    {
      actor,
      path: `/projects/${project.id}/integrations?org=${organizationId}`,
      routes: {
        'GET /api/v1/setting/info': settingInfo,
        [`GET /api/v1/project/${project.id}`]: () =>
          jsonResponse<ProjectReadResponse>({ data: project }),
        [`GET /api/v1/project/${project.id}/projectIntegrations`]: () =>
          isConnectedListFailing
            ? serverDown()
            : jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
                paginatedBody([], { pageSize: 100 }),
              ),
        [`GET /api/v1/organizationUser/${organizationUserId}/integrations`]: () =>
          jsonResponse<MeReadManyIntegrationsResponse>(paginatedBody([drive], { pageSize: 100 })),
        [`GET /api/v1/organization/${organizationId}/integrations`]: serverDown,
      },
    },
    async () => {
      const [retry] = await screen.findAllByRole('button', { name: 'Try again' });
      screen.getByRole('heading', { name: 'Connected integrations' });
      screen.getByRole('heading', { name: 'Connect integration' });
      expect(screen.queryByRole('button', { name: 'Connect Drive' })).toBeNull();

      isConnectedListFailing = false;
      fireEvent.click(retry);
      await screen.findByRole('button', { name: 'Connect Drive' });
      screen.getByText('No integrations are connected to this project yet.');
      within(screen.getByTestId('connectable-scope-Organization')).getByRole('alert');
    },
  );
});

test('a failed owner list leaves its integrations unnamed, and retrying it keeps the names already loaded', async () => {
  const actor = await buildActorInOrganization('owner');
  const { organizationId } = actor;
  const [{ id: organizationUserId }] = actor.me.organizationUsers;
  const project = await buildProjectRecord('Rocket', {
    ownerModel: 'OrganizationUser',
    organizationId,
    userId: actor.me.id,
  });
  const drive = await buildIntegrationSummaryRecord({
    name: 'Drive',
    provider: 'drive',
    ownerModel: 'OrganizationUser',
    organizationId,
    userId: actor.me.id,
  });
  const slack = await buildIntegrationSummaryRecord({
    name: 'Slack',
    provider: 'slack',
    ownerModel: 'Organization',
    organizationId,
  });
  const linkTo = async (integrationId: string) =>
    (await buildProjectIntegration({ projectId: project.id, integrationId })).entity.__serialize();
  const links = [await linkTo(drive.id), await linkTo(slack.id)];
  const { promise: retryHeld, resolve: releaseRetry } = Promise.withResolvers<void>();
  let organizationReads = 0;
  await withPage(
    <ProjectDetailPage projectId={project.id} view="integrations" />,
    {
      actor,
      path: `/projects/${project.id}/integrations?org=${organizationId}`,
      routes: {
        'GET /api/v1/setting/info': settingInfo,
        [`GET /api/v1/project/${project.id}`]: () =>
          jsonResponse<ProjectReadResponse>({ data: project }),
        [`GET /api/v1/project/${project.id}/projectIntegrations`]: () =>
          jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
            paginatedBody(links, { pageSize: 100 }),
          ),
        [`GET /api/v1/organizationUser/${organizationUserId}/integrations`]: () =>
          jsonResponse<MeReadManyIntegrationsResponse>(paginatedBody([drive], { pageSize: 100 })),
        [`GET /api/v1/organization/${organizationId}/integrations`]: async () => {
          organizationReads++;
          if (organizationReads === 1) return serverDown();
          await retryHeld;
          return jsonResponse<MeReadManyIntegrationsResponse>(
            paginatedBody([slack], { pageSize: 100 }),
          );
        },
      },
    },
    async () => {
      const retry = await screen.findByRole('button', { name: 'Try again' });
      await screen.findByRole('button', { name: 'Disconnect Drive' });
      expect(screen.getAllByTestId(/^connected-project-integration-/)).toHaveLength(2);
      expect(screen.queryByText(slack.id)).toBeNull();

      fireEvent.click(retry);
      await waitFor(() => expect(organizationReads).toBe(2));
      screen.getByRole('button', { name: 'Disconnect Drive' });
      releaseRetry();
      await screen.findByText('Slack', { selector: 'span' });
    },
  );
});

test('a failed settings catalog leaves connected integrations in reach', async () => {
  const actor = await buildActor();
  const slack = await buildIntegrationSummaryRecord({
    name: 'Team Slack',
    provider: 'slack',
    ownerModel: 'User',
    userId: actor.me.id,
  });
  await withPage(
    <IntegrationsPage />,
    {
      actor,
      path: '/settings/integrations',
      routes: {
        'GET /api/v1/setting/info': serverDown,
        'GET /api/v1/me/integrations': () =>
          jsonResponse<MeReadManyIntegrationsResponse>(paginatedBody([slack], { pageSize: 1000 })),
        'POST /api/v1/batch/execute': () =>
          batchExecuteResponse([{ status: 200, body: paginatedBody([], { pageSize: 100 }) }]),
      },
    },
    async ({ queryClient }) => {
      const remove = await screen.findByRole('button', { name: 'Delete Team Slack' });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(remove.closest('[inert]')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Settings for Team Slack' })).toBeNull();
    },
  );
});

test('creating a row while its list has failed keeps the error and Try again', async () => {
  let creates = 0;
  await withPage(
    <TokensPage />,
    {
      actor: await buildActor(),
      path: '/settings/tokens',
      routes: {
        'GET /api/v1/me/tokens': serverDown,
        'POST /api/v1/me/tokens': () => {
          creates++;
          return serverDown();
        },
      },
    },
    async ({ queryClient }) => {
      await screen.findByRole('button', { name: 'Try again' });
      fireEvent.click(screen.getByRole('button', { name: /Create token/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: 'CI' } });
      fireEvent.submit(within(dialog).getByLabelText(/Name/).closest('form') as HTMLFormElement);
      await waitFor(() => expect(creates).toBe(1));
      await waitFor(() => expect(queryClient.isMutating() + queryClient.isFetching()).toBe(0));
      await screen.findByRole('button', { name: 'Try again', hidden: true });
      expect(screen.queryByRole('table', { hidden: true })?.closest('[inert]')).toBeTruthy();
    },
  );
});
