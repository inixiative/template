/**
 * @atlas
 * @kind test
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, test } from 'bun:test';
import type {
  BatchExecuteData,
  MeReadManyIntegrationsResponse,
  MeReadManyProjectsResponse,
  OrganizationCreateProjectResponse,
  OrganizationReadManyIntegrationsResponse,
  OrganizationReadManyProjectsResponse,
  OrganizationReadManyUsersResponse,
  OrganizationUserReadManyIntegrationsResponse,
  OrganizationUserReadManyProjectsResponse,
  ProjectCreateProjectIntegrationResponse,
  ProjectIntegrationReadManySettingsResponse,
  ProjectReadManyProjectIntegrationsResponse,
  ProjectReadManySettingsResponse,
  ProjectReadResponse,
  ProjectUpdateResponse,
  SettingInfoResponse,
  SpaceReadManyIntegrationsResponse,
  SpaceReadManyProjectsResponse,
} from '@template/sdk';
import { organizationReadManyProjectsQueryKey } from '@template/sdk';
import { INTEGRATION_ONE_PER } from '@template/shared/integrations/integrationOnePer';
import type { SettingCatalog } from '@template/shared/settings';
import {
  connectableIntegrationScopesForProject,
  type ProjectRecord,
  projectReadQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { IntegrationsPage } from '@template/ui/pages/IntegrationsPage';
import { ProjectDetailPage } from '@template/ui/pages/ProjectDetailPage';
import { ProjectsPage } from '@template/ui/pages/ProjectsPage';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { buildIntegrationSummaryRecord } from '@template/ui/test/buildIntegrationSummaryRecord';
import { buildProjectIntegrationRecord } from '@template/ui/test/buildProjectIntegrationRecord';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';

const emptyTree = { __read: 'read', __manage: 'manage' } as const;

const testCatalog: SettingCatalog = {
  trees: {
    User: emptyTree,
    Organization: emptyTree,
    Space: emptyTree,
    OrganizationUser: emptyTree,
    SpaceUser: emptyTree,
    Project: {
      ...emptyTree,
      general: {
        __label: 'General',
        defaultTimezone: {
          valueType: 'text',
          options: ['UTC', 'America/New_York'].map((value) => ({ value, label: value })),
          defaultValue: 'UTC',
          label: 'Default Timezone',
          description: 'IANA timezone for this project.',
        },
      },
    },
    Integration: emptyTree,
    IntegrationFamily: emptyTree,
    ProjectIntegration: {
      ...emptyTree,
      general: {
        __label: 'General',
        syncEnabled: {
          valueType: 'boolean',
          defaultValue: true,
          label: 'Sync Enabled',
          description: 'Toggle sync for this project integration.',
        },
      },
    },
  },
};

type ProjectList = MeReadManyProjectsResponse &
  OrganizationReadManyProjectsResponse &
  OrganizationUserReadManyProjectsResponse &
  SpaceReadManyProjectsResponse;
const makeProjectListHandler =
  (data: ProjectRecord[] = []) =>
  () =>
    jsonResponse<ProjectList>(paginatedBody(data, { pageSize: 100 }));
const settings = (path: string) => ({
  'GET /api/v1/setting/info': () =>
    jsonResponse<SettingInfoResponse>({ data: { guide: {}, types: testCatalog } }),
  [`GET ${path}/settings`]: () =>
    jsonResponse<ProjectReadManySettingsResponse & ProjectIntegrationReadManySettingsResponse>({
      data: [],
    }),
});
const button = (name: string) => screen.queryByRole('button', { name });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const rename = (name: string) => {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  click('Save details');
};

test('an organization member can open shared projects and create only under their membership', async () => {
  const actor = await buildActorInOrganization('member');
  const organization = actor.me.organizations[0];
  const shared = await buildProjectRecord('Org API', {
    ownerModel: 'Organization',
    organizationId: actor.organizationId,
  });
  const opened: string[] = [];
  await withPage(
    <ProjectsPage onOpenProject={(p) => opened.push(p.id)} />,
    {
      actor,
      path: `/projects?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organization/${actor.organizationId}/projects`]: makeProjectListHandler([
          shared,
        ]),
        [`GET /api/v1/organizationUser/${actor.me.organizationUsers[0].id}/projects`]:
          makeProjectListHandler(),
      },
    },
    async () => {
      await screen.findByText(shared.name);
      expect(screen.queryByTestId('projects-section-personal')).toBeNull();
      expect(screen.queryByRole('tab', { name: 'Personal' })).toBeNull();
      expect(button(`New project in ${organization.name}'s projects`)).toBeNull();
      fireEvent.click(within(screen.getByTestId('projects-section-tenant')).getByText('Open'));
      expect(opened).toEqual([shared.id]);
      fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
      expect(
        await within(screen.getByTestId('projects-section-member')).findByRole('button', {
          name: `New project in Yours in ${organization.name}`,
        }),
      ).toBeDefined();
    },
  );
});

test('an admin creates a shared project in the active organization', async () => {
  const actor = await buildActorInOrganization('admin');
  const endpoint = `/api/v1/organization/${actor.organizationId}/projects`;
  const rows: ProjectRecord[] = [];
  await withPage(
    <ProjectsPage />,
    {
      actor,
      path: `/projects?org=${actor.organizationId}`,
      routes: {
        [`GET ${endpoint}`]: makeProjectListHandler(rows),
        [`POST ${endpoint}`]: async (request) => {
          expect(await request.json()).toMatchObject({ name: 'Billing' });
          const created = await buildProjectRecord('Billing', {
            ownerModel: 'Organization',
            organizationId: actor.organizationId,
          });
          rows.push(created);
          return jsonResponse<OrganizationCreateProjectResponse>({ data: created }, 201);
        },
      },
    },
    async () => {
      fireEvent.click(
        await screen.findByRole('button', {
          name: `New project in ${actor.me.organizations[0].name}'s projects`,
        }),
      );
      fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Billing' } });
      click('Create project');
      await screen.findByText('Billing');
      expect(rows).toHaveLength(1);
    },
  );
});

test('an organization owner can create a space project without a space membership', async () => {
  const actor = await buildActorInSpace({ organization: 'owner' });
  await withPage(
    <ProjectsPage />,
    {
      actor,
      path: `/projects?org=${actor.organizationId}&space=${actor.spaceId}`,
      routes: {
        [`GET /api/v1/space/${actor.spaceId}/projects`]: makeProjectListHandler(),
      },
    },
    async () => {
      await screen.findByRole('button', {
        name: `New project in ${actor.me.spaces[0].name}'s projects`,
      });
    },
  );
});

test('the Personal section renders without tenant tabs', async () => {
  const actor = await buildActor();
  await withPage(
    <ProjectsPage />,
    { actor, path: '/projects', routes: { 'GET /api/v1/me/projects': makeProjectListHandler() } },
    async () => {
      await within(await screen.findByTestId('projects-section-user')).findByRole('button', {
        name: 'New project in Personal',
      });
      expect(screen.queryByRole('tablist')).toBeNull();
    },
  );
});

for (const role of ['member', 'owner'] as const) {
  test(`${role} cannot edit ${role === 'member' ? 'shared projects' : 'another member’s project'}`, async () => {
    const actor = await buildActorInOrganization(role);
    const owner: Parameters<typeof buildProjectRecord>[1] =
      role === 'member'
        ? { ownerModel: 'Organization', organizationId: actor.organizationId }
        : {
            ownerModel: 'OrganizationUser',
            organizationId: actor.organizationId,
            userId: (await actor.buildOrganizationMember('Other')).id,
          };
    const row = await buildProjectRecord('Member Scratchpad', owner);
    const endpoint = `/api/v1/project/${row.id}`;
    await withPage(
      <ProjectDetailPage projectId={row.id} view="settings" />,
      {
        actor,
        path: `/projects/${row.id}/settings?org=${actor.organizationId}`,
        routes: {
          [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
          ...settings(endpoint),
        },
      },
      async () => {
        await screen.findByDisplayValue(row.name);
        expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(true);
        expect(button('Save details')).toBeNull();
        expect(!!button('Delete project')).toBe(role === 'owner');
        if (role === 'member')
          expect(
            ((await screen.findByLabelText('Default Timezone')) as HTMLSelectElement).disabled,
          ).toBe(true);
      },
    );
  });
}

for (const role of ['admin', 'owner'] as const) {
  test(`an ${role} edits and deletes a shared project and invalidates fresh caches`, async () => {
    const actor = await buildActorInOrganization(role);
    const row = await buildProjectRecord('Org Flagship', {
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    });
    const endpoint = `/api/v1/project/${row.id}`;
    const listKey = organizationReadManyProjectsQueryKey({
      path: { id: actor.organizationId },
      query: { pageSize: 100 },
    });
    const Detail = () => {
      const [open, setOpen] = useState(true);
      return open ? (
        <ProjectDetailPage
          projectId={row.id}
          view="settings"
          onNavigateBack={() => setOpen(false)}
        />
      ) : (
        <p>Back to list</p>
      );
    };
    let deleted = false;
    await withPage(
      <Detail />,
      {
        actor,
        path: `/projects/${row.id}/settings?org=${actor.organizationId}`,
        routes: {
          [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
          ...settings(endpoint),
          [`GET /api/v1/organization/${actor.organizationId}/users`]: () =>
            jsonResponse<OrganizationReadManyUsersResponse>(paginatedBody([], { pageSize: 1000 })),
          [`PATCH ${endpoint}`]: async (request) => {
            expect(await request.json()).toMatchObject({ name: 'New name' });
            row.name = 'New name';
            return jsonResponse<ProjectUpdateResponse>({ data: row });
          },
          [`DELETE ${endpoint}`]: () => {
            deleted = true;
            return new Response(null, { status: 204 });
          },
        },
      },
      async ({ queryClient }) => {
        await screen.findByDisplayValue(row.name);
        expect(
          ((await screen.findByLabelText('Default Timezone')) as HTMLSelectElement).disabled,
        ).toBe(false);
        queryClient.setQueryData(listKey, { data: [row] });
        rename('New name');
        await waitFor(() => expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true));
        expect(row.name).toBe('New name');
        queryClient.setQueryData(listKey, { data: [row] });
        expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(false);
        click('Delete project');
        await answerConfirmation('Delete project');
        await screen.findByText('Back to list');
        expect(deleted).toBe(true);
        expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(projectReadQueryOptions(row.id).queryKey)).toBeUndefined();
      },
    );
  });
}

for (const role of ['member', 'owner'] as const) {
  test(`a space project shows only connectable integrations and gates changes for the ${role}`, async () => {
    const actor = await buildActorInSpace(
      role === 'member' ? { space: role } : { organization: role },
    );
    const space = {
      ownerModel: 'Space',
      organizationId: actor.organizationId,
      spaceId: actor.spaceId,
    } as const;
    const row = {
      ...(await buildProjectRecord('Edge Service', space)),
      readAccess: 'tenant' as const,
    };
    const github = await buildIntegrationSummaryRecord({ name: 'GitHub Space', ...space });
    const linear = await buildIntegrationSummaryRecord({ name: 'Linear Space', ...space });
    const slack = await buildIntegrationSummaryRecord({
      name: 'Slack Org',
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    });
    const connected = await buildProjectIntegrationRecord(row, github);
    const projectIntegrations = [connected];
    const endpoint = `/api/v1/project/${row.id}`;
    const projectIntegrationPath = `/api/v1/projectIntegration/${connected.id}`;
    const writes: string[] = [];
    await withPage(
      <ProjectDetailPage
        projectId={row.id}
        view="integrations"
        renderProjectIntegrationResources={({ projectIntegration: { id, integration } }) => (
          <div>
            Custom resources for {integration.name} ({id})
          </div>
        )}
      />,
      {
        actor,
        path: `/projects/${row.id}/integrations?org=${actor.organizationId}&space=${actor.spaceId}`,
        routes: {
          [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
          [`GET ${endpoint}/projectIntegrations`]: () =>
            jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
              paginatedBody(projectIntegrations, { pageSize: 100 }),
            ),
          [`GET /api/v1/space/${actor.spaceId}/integrations`]: () =>
            jsonResponse<SpaceReadManyIntegrationsResponse>(
              paginatedBody([github, linear], { pageSize: 100 }),
            ),
          [`GET /api/v1/organization/${actor.organizationId}/integrations`]: () =>
            jsonResponse<OrganizationReadManyIntegrationsResponse>(
              paginatedBody([slack], { pageSize: 100 }),
            ),
          ...settings(projectIntegrationPath),
          [`POST ${endpoint}/projectIntegrations`]: async (request) => {
            expect(await request.json()).toMatchObject({ integrationId: slack.id });
            const added = await buildProjectIntegrationRecord(row, slack);
            projectIntegrations.push(added);
            writes.push('connect');
            return jsonResponse<ProjectCreateProjectIntegrationResponse>({ data: added }, 201);
          },
          [`DELETE ${projectIntegrationPath}`]: () => {
            projectIntegrations.shift();
            writes.push('disconnect');
            return new Response(null, { status: 204 });
          },
        },
      },
      async () => {
        await screen.findByText('GitHub Space');
        const available = within(await screen.findByTestId('connectable-scope-Space'));
        await available.findByText('Linear Space');
        expect(available.queryByText('GitHub Space')).toBeNull();
        await within(await screen.findByTestId('connectable-scope-Organization')).findByText(
          'Slack Org',
        );
        if (role === 'member') {
          expect(button('Connect Linear Space')).toBeNull();
          expect(button('Disconnect GitHub Space')).toBeNull();
          expect(writes).toEqual([]);
          return;
        }
        click('Configure GitHub Space');
        const details = within(
          await screen.findByTestId(`project-integration-details-${connected.id}`),
        );
        expect(
          details.getByText(`Custom resources for GitHub Space (${connected.id})`),
        ).toBeDefined();
        expect(((await details.findByLabelText('Sync Enabled')) as HTMLInputElement).disabled).toBe(
          false,
        );
        click('Connect Slack Org');
        await screen.findByRole('button', { name: 'Disconnect Slack Org' });
        click('Disconnect GitHub Space');
        await answerConfirmation('Disconnect');
        await screen.findByRole('button', { name: 'Connect GitHub Space' });
        expect(writes).toEqual(['connect', 'disconnect']);
      },
    );
  });
}

test('only personal projects belonging to the actor offer their integrations', async () => {
  const { me } = await buildActor();
  const other = await buildActor();
  const auth = {
    user: me,
    organizations: null,
    organizationUsers: null,
    spaces: null,
    spaceUsers: null,
  };
  const scopes = async (userId: string) =>
    connectableIntegrationScopesForProject(
      await buildProjectRecord('Personal', { ownerModel: 'User', userId }),
      auth,
    ).map((scope) => scope.ownerModel);
  expect(await scopes(other.me.id)).toEqual([]);
  expect(await scopes(me.id)).toEqual(['User']);
});

test('a project no person owns offers yours only when a provider takes one from each user', async () => {
  const actor = await buildActorInOrganization('member');
  const { organizationId, me } = actor;
  const yours = { ownerModel: 'OrganizationUser', organizationId, userId: me.id } as const;
  const row: ProjectRecord = {
    ...(await buildProjectRecord('Atlas', { ownerModel: 'Organization', organizationId })),
    operateAccess: 'tenant',
  };
  const linear = await buildIntegrationSummaryRecord({
    name: 'Linear Mine',
    provider: 'linear',
    ...yours,
  });
  const slack = await buildIntegrationSummaryRecord({
    name: 'Slack Mine',
    provider: 'slack',
    ...yours,
  });
  const endpoint = `/api/v1/project/${row.id}`;
  const withProjectIntegrations = (run: PageRun) =>
    withPage(
      <ProjectDetailPage projectId={row.id} view="integrations" />,
      {
        actor,
        path: `/projects/${row.id}/integrations?org=${organizationId}`,
        routes: {
          [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
          [`GET ${endpoint}/projectIntegrations`]: () =>
            jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
              paginatedBody([], { pageSize: 100 }),
            ),
          [`GET /api/v1/organization/${organizationId}/integrations`]: () =>
            jsonResponse<OrganizationReadManyIntegrationsResponse>(
              paginatedBody([], { pageSize: 100 }),
            ),
          [`GET /api/v1/organizationUser/${me.organizationUsers[0].id}/integrations`]: () =>
            jsonResponse<OrganizationUserReadManyIntegrationsResponse>(
              paginatedBody([linear, slack], { pageSize: 100 }),
            ),
        },
      },
      run,
    );

  await withProjectIntegrations(async () => {
    await screen.findByTestId('connectable-scope-Organization');
    expect(screen.queryByTestId('connectable-scope-OrganizationUser')).toBeNull();
  });

  INTEGRATION_ONE_PER.linear = ['projectPerUser'];
  try {
    await withProjectIntegrations(async () => {
      await screen.findByRole('button', { name: 'Connect Linear Mine' });
      expect(screen.queryByText('Slack Mine')).toBeNull();
    });
  } finally {
    delete INTEGRATION_ONE_PER.linear;
  }
});

test('a rejected personal project edit shows an inline error and keeps the value', async () => {
  const actor = await buildActor();
  const row = await buildProjectRecord('My Personal', { ownerModel: 'User', userId: actor.me.id });
  const endpoint = `/api/v1/project/${row.id}`;
  await withPage(
    <ProjectDetailPage projectId={row.id} view="settings" />,
    {
      actor,
      path: `/projects/${row.id}/settings`,
      routes: {
        [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
        ...settings(endpoint),
        [`PATCH ${endpoint}`]: () =>
          Response.json({ message: 'Project name invalid' }, { status: 422 }),
      },
    },
    async () => {
      await screen.findByDisplayValue(row.name);
      rename('Bad Name');
      expect((await screen.findByRole('alert')).textContent).toBeTruthy();
      expect(screen.getByDisplayValue('Bad Name')).toBeDefined();
    },
  );
});

test.each([
  [
    'gives a reason',
    () => Response.json({ message: 'Still in use' }, { status: 409 }),
    'Still in use',
  ],
  ['gives none', () => new Response('', { status: 502 }), 'Request failed'],
])('a refused connect or disconnect that %s shows an error in its own card, and the row stays', async (_case, refuse, message) => {
  const actor = await buildActor();
  const owner = { ownerModel: 'User', userId: actor.me.id } as const;
  const row = await buildProjectRecord('My Personal', owner);
  const github = await buildIntegrationSummaryRecord({ name: 'GitHub Mine', ...owner });
  const linear = await buildIntegrationSummaryRecord({ name: 'Linear Mine', ...owner });
  const connected = await buildProjectIntegrationRecord(row, github);
  const endpoint = `/api/v1/project/${row.id}`;
  await withPage(
    <ProjectDetailPage projectId={row.id} view="integrations" />,
    {
      actor,
      path: `/projects/${row.id}/integrations`,
      routes: {
        [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: row }),
        [`GET ${endpoint}/projectIntegrations`]: () =>
          jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
            paginatedBody([connected], { pageSize: 100 }),
          ),
        'GET /api/v1/me/integrations': () =>
          jsonResponse<MeReadManyIntegrationsResponse>(
            paginatedBody([github, linear], { pageSize: 100 }),
          ),
        ...settings(`/api/v1/projectIntegration/${connected.id}`),
        [`POST ${endpoint}/projectIntegrations`]: refuse,
        [`DELETE /api/v1/projectIntegration/${connected.id}`]: refuse,
      },
    },
    async () => {
      await screen.findByRole('button', { name: 'Connect Linear Mine' });
      const connectTitle = screen.getByText('Connect integration');
      click('Disconnect GitHub Mine');
      await answerConfirmation('Disconnect');
      const disconnectError = await screen.findByRole('alert');
      expect(disconnectError.textContent).toBe(message);
      expect(
        connectTitle.compareDocumentPosition(disconnectError) & Node.DOCUMENT_POSITION_PRECEDING,
      ).toBeTruthy();
      click('Connect Linear Mine');
      await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
      const connectError = screen.getAllByRole('alert')[1] as HTMLElement;
      expect(connectError.textContent).toBe(message);
      expect(
        connectTitle.compareDocumentPosition(connectError) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(button('Connect Linear Mine')).toBeTruthy();
      expect(button('Disconnect GitHub Mine')).toBeTruthy();
    },
  );
});

test.each([
  'integrations',
  'project',
] as const)('the integrations page and a project share every integration of their owner, starting from the %s page', async (firstPage) => {
  const actor = await buildActor();
  const owner = { ownerModel: 'User', userId: actor.me.id } as const;
  const project = await buildProjectRecord('My Personal', owner);
  const integrations = [
    await buildIntegrationSummaryRecord({
      name: 'GitHub Mine',
      provider: 'githubOrganization',
      ...owner,
    }),
    await buildIntegrationSummaryRecord({ name: 'Linear Mine', provider: 'linear', ...owner }),
  ];
  const endpoint = `/api/v1/project/${project.id}`;
  const BothPages = () => {
    const [openPage, setOpenPage] = useState<'integrations' | 'project'>(firstPage);
    return (
      <>
        <button type="button" onClick={() => setOpenPage('integrations')}>
          Go to integrations
        </button>
        <button type="button" onClick={() => setOpenPage('project')}>
          Go to project
        </button>
        {openPage === 'integrations' ? (
          <IntegrationsPage />
        ) : (
          <ProjectDetailPage projectId={project.id} view="integrations" />
        )}
      </>
    );
  };
  const pages = {
    integrations: async () => {
      click('Go to integrations');
      await screen.findByText('GitHub Mine');
      expect(screen.getByText('Linear Mine')).toBeDefined();
    },
    project: async () => {
      click('Go to project');
      await screen.findByRole('button', { name: 'Connect GitHub Mine' });
      expect(button('Connect Linear Mine')).toBeTruthy();
    },
  };
  await withPage(
    <BothPages />,
    {
      actor,
      path: '/settings/integrations',
      routes: {
        [`GET ${endpoint}`]: () => jsonResponse<ProjectReadResponse>({ data: project }),
        [`GET ${endpoint}/projectIntegrations`]: () =>
          jsonResponse<ProjectReadManyProjectIntegrationsResponse>(
            paginatedBody([], { pageSize: 1000 }),
          ),
        ...settings(endpoint),
        'GET /api/v1/me/integrations': (_request, url) => {
          const page = Number(url.searchParams.get('page') ?? 1);
          return jsonResponse<MeReadManyIntegrationsResponse>(
            paginatedBody(integrations.slice(page - 1, page), { page, pageSize: 1, total: 2 }),
          );
        },
        'POST /api/v1/batch/execute': async (request) => {
          const { requests } = (await request.json()) as BatchExecuteData['body'];
          return batchExecuteResponse(
            requests.flat().map(() => ({
              status: 200,
              body: paginatedBody([], { pageSize: 1000 }),
            })),
          );
        },
      },
    },
    async () => {
      const secondPage = firstPage === 'project' ? 'integrations' : 'project';
      await pages[firstPage]();
      await pages[secondPage]();
      await pages[firstPage]();
    },
  );
});

test('a public-only reader does not see the Integrations tab or fetch project integrations', async () => {
  const actor = await buildActor();
  const project = {
    ...(await buildProjectRecord('Public Showcase', {
      ownerModel: 'Organization',
      organizationId: '01900000-0000-7000-8000-000000000099',
    })),
    readAccess: 'public' as const,
  };
  let fetchedIntegrations = false;
  await withPage(
    <ProjectDetailPage projectId={project.id} view="integrations" />,
    {
      actor,
      path: `/projects/${project.id}/integrations`,
      routes: {
        [`GET /api/v1/project/${project.id}`]: () =>
          jsonResponse<ProjectReadResponse>({ data: project }),
        [`GET /api/v1/project/${project.id}/projectIntegrations`]: () => {
          fetchedIntegrations = true;
          return Response.json({ message: 'Forbidden' }, { status: 403 });
        },
      },
    },
    async () => {
      await screen.findByText('You do not have permission to view integrations for this project.');
      expect(button('Integrations')).toBeNull();
      expect(fetchedIntegrations).toBe(false);
    },
  );
});

test('missing projects render an inline not-found message', async () => {
  const actor = await buildActor();
  await withPage(
    <ProjectDetailPage projectId="missing-id" view="settings" />,
    {
      actor,
      path: '/projects/missing-id/settings',
      routes: {
        'GET /api/v1/project/missing-id': () =>
          Response.json({ message: 'Not found' }, { status: 404 }),
      },
    },
    async () => {
      await screen.findByText(
        'This project could not be loaded or you do not have permission to view it.',
      );
    },
  );
});
