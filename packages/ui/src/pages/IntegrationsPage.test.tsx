/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import {
  buildIntegration,
  buildIntegrationFamily,
  buildOrganization,
  buildSpace,
  buildUser,
} from '@template/db/test';
import { flowReadQueryKeyFor } from '@template/ui/lib/flows/flowReadQueryOptions';
import {
  type IntegrationProvider,
  integrationProviderValues,
} from '@template/ui/lib/integrationProviders';
import {
  type IntegrationConnectFlows,
  IntegrationsPage,
  type ProviderFitsOwner,
} from '@template/ui/pages/IntegrationsPage';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import { useState } from 'react';

const initialState = useAppStore.getState();

type StoredIntegration = Record<string, unknown> & {
  id: string;
  name: string;
  provider: IntegrationProvider | null;
};

type ListRequest = { method: 'GET'; path: string; page: number; pageSize: number };
type ApiRequest = ListRequest | { method: 'POST' | 'DELETE'; path: string; body?: unknown };

type storedProjectIntegrationEntry = {
  rows: Array<{ id: string; projectId: string; project?: { id: string; name: string } }>;
  total?: number;
};

let stored: Record<string, StoredIntegration[]>;
let storedFamilies: Record<string, Record<string, unknown>[]>;
let storedProjectIntegrations: Record<string, storedProjectIntegrationEntry>;
let batchRequests: Array<Array<{ method: string; path: string }>>;
let unbatchedProjectIntegrationGets: string[];
let requests: ApiRequest[];
let permissionChecks: Array<{ model: string; id: unknown; action: unknown }>;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let client: QueryClient;
let owner: Awaited<ReturnType<typeof buildUser>>['entity'];

const buildStoredIntegrationRow = async (
  name: string,
  provider: StoredIntegration['provider'],
): Promise<StoredIntegration> => {
  const { entity } = await buildIntegration({
    name,
    provider,
    ownerModel: 'User',
    userId: owner.id,
  });
  return entity.__serialize() as StoredIntegration;
};

const setTenantContextAndStubManagePermission = (
  context: TenantContext,
  canManage: boolean | readonly string[],
) =>
  useAppStore.setState((state) => ({
    tenant: { ...state.tenant, context },
    permissions: {
      ...state.permissions,
      check: (model, record, action) => {
        permissionChecks.push({ model, id: record.id, action });
        const managesModel = typeof canManage === 'boolean' ? canManage : canManage.includes(model);
        return managesModel && action === 'manage';
      },
    },
  }));

type RenderPageOptions = {
  connectFlows?: IntegrationConnectFlows;
  providerFitsOwner?: ProviderFitsOwner;
  entry?: string;
};

const pageElement = ({
  connectFlows,
  providerFitsOwner,
  entry = '/settings/integrations',
}: RenderPageOptions = {}) => (
  <QueryClientProvider client={client}>
    <RouterProvider
      router={createRouter({
        routeTree: createRootRoute({
          component: () => (
            <IntegrationsPage connectFlows={connectFlows} providerFitsOwner={providerFitsOwner} />
          ),
        }),
        history: createMemoryHistory({ initialEntries: [entry] }),
      })}
    />
  </QueryClientProvider>
);

const renderPage = (options: RenderPageOptions = {}) => render(pageElement(options));

const ownerSection = (sectionKey: string) =>
  within(screen.getByTestId(`integrations-section-${sectionKey}`));

const providerItems = (container: HTMLElement = document.body) => [
  ...container.querySelectorAll<HTMLElement>('[data-key]'),
];

const providerItem = (provider: string, container: HTMLElement = document.body) => {
  const item = container.querySelector<HTMLElement>(`[data-key="${provider}"]`);
  if (!item) throw new Error(`No ${provider} item`);
  return item;
};

const sectionElement = (sectionKey: string) =>
  screen.getByTestId(`integrations-section-${sectionKey}`);

const providerOrder = (sectionKey: string) =>
  providerItems(sectionElement(sectionKey)).map((item) => item.dataset.key);

const joinOrganization = (organization: { id: string }) => {
  const membershipId = '0195f7a2-0000-7000-8000-00000000a001';
  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      organizationUsers: {
        [organization.id]: { id: membershipId, organizationId: organization.id, userId: owner.id },
      } as unknown as typeof state.auth.organizationUsers,
    },
  }));
  return membershipId;
};

const listRequests = () =>
  requests.filter((request): request is ListRequest => request.method === 'GET');

const waitForOwnerListRequest = () =>
  waitFor(() => expect(listRequests().length).toBeGreaterThanOrEqual(1));

beforeEach(async () => {
  owner = (await buildUser()).entity;
  stored = {};
  storedFamilies = {};
  storedProjectIntegrations = {};
  batchRequests = [];
  unbatchedProjectIntegrationGets = [];
  requests = [];
  permissionChecks = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const intercept = async (input: RequestInfo | URL) => {
    const request = input as Request;
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === 'POST' && path === '/api/v1/batch/execute') {
      const payload = (await request.json()) as {
        requests: Array<Array<{ method: string; path: string }>>;
      };
      const round = payload.requests?.[0] ?? [];
      batchRequests.push(round);
      const responses = round.map((item) => {
        const itemPath = item.path.split('?')[0] ?? item.path;
        if (item.method === 'GET' && itemPath.endsWith('/projectIntegrations')) {
          const entry = storedProjectIntegrations[itemPath];
          const rows = entry?.rows ?? [];
          const total = entry?.total ?? rows.length;
          return {
            status: 200,
            body: {
              data: rows,
              pagination: {
                page: 1,
                pageSize: 100,
                total,
                totalPages: Math.ceil(total / 100) || 1,
              },
            },
          };
        }
        return { status: 404, body: { message: 'Not found' } };
      });
      return batchExecuteResponse(responses);
    }
    if (request.method === 'GET' && path.endsWith('/projectIntegrations')) {
      unbatchedProjectIntegrationGets.push(path);
      const entry = storedProjectIntegrations[path];
      const rows = entry?.rows ?? [];
      const total = entry?.total ?? rows.length;
      return Response.json({
        data: rows,
        pagination: { page: 1, pageSize: 100, total, totalPages: Math.ceil(total / 100) || 1 },
      });
    }
    if (request.method === 'GET' && path === '/api/v1/setting/info') {
      return Response.json({
        data: {
          guide: {},
          types: { trees: { Integration: { __read: 'read', __manage: 'manage' } } },
        },
      });
    }
    if (request.method === 'GET' && path.endsWith('/integrationFamilies')) {
      const families = storedFamilies[path] ?? [];
      return Response.json({
        data: families,
        pagination: { page: 1, pageSize: 1000, total: families.length, totalPages: 1 },
      });
    }
    if (request.method === 'GET' && path.endsWith('/integrations')) {
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 100);
      requests.push({ method: 'GET', path, page, pageSize });
      const matching = stored[path] ?? [];
      return Response.json({
        data: matching.slice((page - 1) * pageSize, page * pageSize),
        pagination: {
          page,
          pageSize,
          total: matching.length,
          totalPages: Math.ceil(matching.length / pageSize),
        },
      });
    }
    if (request.method === 'POST' && path.endsWith('/integrations')) {
      const body = (await request.json()) as {
        name: string;
        provider: IntegrationProvider | null;
      };
      requests.push({ method: 'POST', path, body });
      const integration = await buildStoredIntegrationRow(body.name, body.provider);
      stored[path] = [...(stored[path] ?? []), integration];
      return Response.json({ data: integration }, { status: 201 });
    }
    if (request.method === 'DELETE' && path.startsWith('/api/v1/integration/')) {
      requests.push({ method: 'DELETE', path });
      const id = path.split('/').pop();
      for (const key of Object.keys(stored)) {
        stored[key] = (stored[key] ?? []).filter((integration) => integration.id !== id);
      }
      return new Response(null, { status: 204 });
    }
    return Response.json({ message: 'Unexpected request' }, { status: 400 });
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  useAppStore.setState((state) => ({
    auth: { ...state.auth, user: owner.__serialize(), isAuthenticated: true },
  }));
  setTenantContextAndStubManagePermission({ type: 'user' }, true);
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
  useAppStore.setState(initialState);
  client.clear();
});

describe('IntegrationsPage', () => {
  it('renders every catalog provider with its own status', async () => {
    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Engineering', 'githubOrganization'),
    ];
    renderPage();
    await screen.findByText('Engineering');

    for (const label of [
      'Slack',
      'Microsoft Teams',
      'Linear',
      'Notion',
      'GitHub user',
      'GitHub organization',
      'Archive',
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(within(providerItem('githubOrganization')).getByText('Connected')).toBeTruthy();
    expect(await within(providerItem('slack')).findByText('Not connected')).toBeTruthy();
  });

  it("links a family member to its family's settings page, and leaves the rest unlinked", async () => {
    const navigateKeepingSearchParams = spyOn(
      useAppStore.getState().navigation,
      'navigateKeepingSearchParams',
    );
    const integrationFamilyId = '0195f7a2-0000-7000-8000-00000000f001';
    stored['/api/v1/me/integrations'] = [
      { ...(await buildStoredIntegrationRow('Drive', 'drive')), integrationFamilyId },
      await buildStoredIntegrationRow('Team chat', 'slack'),
    ];
    renderPage();
    await screen.findByText('Drive');

    expect(screen.queryByRole('button', { name: 'Family settings for Team chat' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Family settings for Drive' }));
    expect(navigateKeepingSearchParams).toHaveBeenCalledWith(
      `/settings/integrations/families/${integrationFamilyId}`,
      'context',
    );
  });

  it('reads every provider section from one list request per owner across tabs', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    const membershipId = joinOrganization(organization);
    setTenantContextAndStubManagePermission(
      { type: 'organization', organization } as unknown as TenantContext,
      true,
    );
    stored[`/api/v1/organization/${organization.id}/integrations`] = [
      await buildStoredIntegrationRow('Engineering', 'githubOrganization'),
    ];
    renderPage();
    await screen.findByText('Engineering');
    expect(providerItems(sectionElement('tenant')).length).toBe(
      integrationProviderValues.length + 1,
    );
    expect(listRequests()).toEqual([
      {
        method: 'GET',
        path: `/api/v1/organization/${organization.id}/integrations`,
        page: 1,
        pageSize: 1000,
      },
    ]);

    fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
    await waitFor(() => expect(listRequests()).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(listRequests()).toEqual([
      {
        method: 'GET',
        path: `/api/v1/organization/${organization.id}/integrations`,
        page: 1,
        pageSize: 1000,
      },
      {
        method: 'GET',
        path: `/api/v1/organizationUser/${membershipId}/integrations`,
        page: 1,
        pageSize: 1000,
      },
    ]);
    expect(providerItems(sectionElement('member')).length).toBe(
      integrationProviderValues.length + 1,
    );
  });

  it('marks providers disabled when the actor cannot manage the owner', async () => {
    setTenantContextAndStubManagePermission({ type: 'user' }, false);
    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Engineering', 'githubOrganization'),
    ];
    renderPage();
    await screen.findByText('Engineering');

    expect(within(providerItem('githubOrganization')).getByText('Connected')).toBeTruthy();
    expect(await within(providerItem('slack')).findByText('Disabled')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Connect Slack' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Add custom' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: 'Delete Engineering' })).toBeNull();
  });

  it('groups each integration under its provider', async () => {
    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Frontend repo', 'githubOrganization'),
      await buildStoredIntegrationRow('Backend repo', 'githubOrganization'),
      await buildStoredIntegrationRow('Team chat', 'slack'),
      await buildStoredIntegrationRow('Legacy', null),
    ];
    renderPage();
    await screen.findByText('Team chat');
    await screen.findByText('Legacy');

    const github = within(providerItem('githubOrganization'));
    expect(github.getByText('Frontend repo')).toBeTruthy();
    expect(github.getByText('Backend repo')).toBeTruthy();
    expect(github.queryByText('Team chat')).toBeNull();
    expect(within(providerItem('slack')).getByText('Team chat')).toBeTruthy();
    expect(within(providerItem('custom')).getByText('Legacy')).toBeTruthy();
    expect(within(providerItem('linear')).queryByTestId('integration-row')).toBeNull();
  });

  it('collapses large provider groups by default without prefetching collapsed rows and reveals all when expanded', async () => {
    const repos: StoredIntegration[] = [];
    for (let index = 1; index <= 102; index++) {
      repos.push(
        await buildStoredIntegrationRow(
          `Repo ${String(index).padStart(3, '0')}`,
          'githubOrganization',
        ),
      );
    }
    const slack = await buildStoredIntegrationRow('Team chat', 'slack');
    stored['/api/v1/me/integrations'] = [...repos, slack];
    renderPage();
    await screen.findByText('Team chat');
    const github = within(providerItem('githubOrganization'));
    expect(github.queryAllByTestId('integration-row')).toHaveLength(0);

    // Collapsed 102-item group must not fire batch projectIntegrations queries; only expanded Slack does
    await waitFor(() => expect(batchRequests).toHaveLength(1));
    expect(batchRequests[0]).toEqual([
      { method: 'GET', path: `/api/v1/integration/${slack.id}/projectIntegrations?pageSize=100` },
    ]);
    expect(unbatchedProjectIntegrationGets).toHaveLength(0);

    fireEvent.click(github.getByRole('button', { name: 'Show 102' }));
    await github.findByText('Repo 102', {}, { timeout: 5_000 });

    expect(github.getAllByTestId('integration-row')).toHaveLength(102);
    expect(within(providerItem('slack')).getAllByTestId('integration-row')).toHaveLength(1);
    expect(listRequests()).toHaveLength(1);
  });

  it('keeps remaining rows visible when a hidden collapsible group drops to 2 items', async () => {
    const first = await buildStoredIntegrationRow('One', 'slack');
    const second = await buildStoredIntegrationRow('Two', 'slack');
    const third = await buildStoredIntegrationRow('Three', 'slack');
    stored['/api/v1/me/integrations'] = [first, second, third];
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Show 3' }));
    const slack = () => within(providerItem('slack'));
    await slack().findByText('One');
    fireEvent.click(slack().getByRole('button', { name: 'Hide' }));
    expect(slack().queryByText('One')).toBeNull();

    // Deleting one outside (e.g. websocket update) drops count to 2 and must reveal the rows
    stored['/api/v1/me/integrations'] = [first, second];
    await act(async () => {
      await client.invalidateQueries();
    });
    expect(await slack().findByText('One')).toBeTruthy();
    expect(slack().getByText('Two')).toBeTruthy();
    expect(slack().queryByRole('button', { name: /Show|Hide/ })).toBeNull();
  });

  it('batches linked project counts, shows total beyond pageSize, and navigates to project integrations', async () => {
    const navigateKeepingSearchParams = spyOn(
      useAppStore.getState().navigation,
      'navigateKeepingSearchParams',
    );
    try {
      const github = await buildStoredIntegrationRow('Acme GitHub', 'githubOrganization');
      const slack = await buildStoredIntegrationRow('Acme Slack', 'slack');
      stored['/api/v1/me/integrations'] = [github, slack];
      storedProjectIntegrations[`/api/v1/integration/${github.id}/projectIntegrations`] = {
        total: 120,
        rows: [
          { id: 'pi-1', projectId: 'proj-alpha', project: { id: 'proj-alpha', name: 'Alpha' } },
          { id: 'pi-2', projectId: 'proj-beta', project: { id: 'proj-beta', name: 'Beta' } },
        ],
      };
      renderPage();
      await screen.findByText('Acme GitHub');

      const countButton = await screen.findByRole('button', { name: '120 projects' });
      expect(batchRequests).toHaveLength(1);
      expect(batchRequests[0]).toHaveLength(2);
      expect(unbatchedProjectIntegrationGets).toHaveLength(0);

      fireEvent.click(countButton);
      expect(await screen.findByText('Showing first 2 of 120')).toBeTruthy();
      fireEvent.click(await screen.findByRole('button', { name: 'Alpha' }));
      expect(navigateKeepingSearchParams).toHaveBeenCalledWith(
        '/projects/proj-alpha/integrations',
        'context',
      );
    } finally {
      navigateKeepingSearchParams.mockRestore();
    }
  });

  it('filters available integrations via search and keeps the search box clearable even when <= 4 remain', async () => {
    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Connected Slack', 'slack'),
    ];
    renderPage({
      providerFitsOwner: (provider) =>
        ['slack', 'linear', 'notion', 'jira', 'drive', 'confluence'].includes(provider),
    });
    await screen.findByText('Connected Slack');

    const search = screen.getByLabelText('Search integrations');
    fireEvent.change(search, { target: { value: 'slack' } });
    expect(screen.getByText('Already connected above for "slack".')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'linear' } });
    expect(within(providerItem('linear')).getByText('Linear')).toBeTruthy();
    expect(document.querySelector('[data-key="notion"]')).toBeNull();

    // Connect Linear -> available count drops to 4, search input must still stay rendered so user can clear it
    fireEvent.click(screen.getByRole('button', { name: 'Connect Linear' }));
    fireEvent.change(screen.getByLabelText('Integration name'), { target: { value: 'Eng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(within(providerItem('linear')).getByText('Eng')).toBeTruthy());

    const clearableSearch = screen.getByLabelText('Search integrations');
    fireEvent.change(clearableSearch, { target: { value: '' } });
    expect(within(providerItem('notion')).getByText('Notion')).toBeTruthy();
  });

  it('shows your own integrations only on the personal page, and a tenant page only its member and tenant ones', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    const space = (await buildSpace({ organizationId: organization.id })).entity.__serialize();
    stored['/api/v1/me/integrations'] = [await buildStoredIntegrationRow('My notes', 'notion')];
    stored[`/api/v1/organization/${organization.id}/integrations`] = [
      await buildStoredIntegrationRow('Company', 'notion'),
    ];
    stored[`/api/v1/space/${space.id}/integrations`] = [
      await buildStoredIntegrationRow('Workspace', 'notion'),
    ];

    renderPage();
    await screen.findByText('My notes');

    act(() =>
      setTenantContextAndStubManagePermission(
        { type: 'organization', organization } as unknown as TenantContext,
        true,
      ),
    );
    await waitFor(() => expect(ownerSection('tenant').getByText('Company')).toBeTruthy());
    expect(screen.queryByText('My notes')).toBeNull();
    expect(screen.queryByText('Personal')).toBeNull();

    act(() =>
      setTenantContextAndStubManagePermission(
        { type: 'space', organization, space } as unknown as TenantContext,
        true,
      ),
    );
    await waitFor(() => expect(ownerSection('tenant').getByText('Workspace')).toBeTruthy());
    expect(screen.queryByText('Company')).toBeNull();
    expect(screen.queryByText('My notes')).toBeNull();

    expect([...new Set(listRequests().map((request) => request.path))]).toEqual([
      '/api/v1/me/integrations',
      `/api/v1/organization/${organization.id}/integrations`,
      `/api/v1/space/${space.id}/integrations`,
    ]);
    expect(permissionChecks).toContainEqual({ model: 'user', id: owner.id, action: 'manage' });
    expect(permissionChecks).toContainEqual({
      model: 'organization',
      id: organization.id,
      action: 'manage',
    });
    expect(permissionChecks).toContainEqual({ model: 'space', id: space.id, action: 'manage' });
    expect(permissionChecks.every((check) => check.action === 'manage')).toBe(true);
  });

  describe('a family product', () => {
    const familyOf = async (key: 'google' | 'github') =>
      (
        await buildIntegrationFamily({ key, ownerModel: 'User', userId: owner.id })
      ).entity.__serialize();

    it('sends you to set up a family when the owner has none of its key', async () => {
      const navigateKeepingSearchParams = spyOn(
        useAppStore.getState().navigation,
        'navigateKeepingSearchParams',
      );
      renderPage();
      await waitForOwnerListRequest();

      fireEvent.click(screen.getByRole('button', { name: 'Connect Google Drive' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Set up a Google family' }));
      expect(screen.queryByLabelText('Integration name')).toBeNull();
      expect(navigateKeepingSearchParams).toHaveBeenCalledWith(
        '/settings/integrations/families',
        'context',
      );
    });

    it('connects a grouping-only product with no family; the server sets one up', async () => {
      renderPage();
      await waitForOwnerListRequest();

      fireEvent.click(screen.getByRole('button', { name: 'Connect Jira' }));
      fireEvent.change(await screen.findByLabelText('Integration name'), {
        target: { value: 'Tickets' },
      });
      expect(screen.queryByRole('button', { name: /Set up a/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await waitFor(() =>
        expect(requests.find((request) => request.method === 'POST')).toMatchObject({
          body: { name: 'Tickets', provider: 'jira' },
        }),
      );
    });

    it("joins the owner's only family of its key without asking", async () => {
      const google = await familyOf('google');
      storedFamilies['/api/v1/me/integrationFamilies'] = [google];
      renderPage();
      await waitForOwnerListRequest();

      fireEvent.click(screen.getByRole('button', { name: 'Connect Google Drive' }));
      await waitFor(() => expect(screen.getByLabelText('Integration name')).toBeTruthy());
      expect(screen.queryByLabelText('Family')).toBeNull();
      fireEvent.change(screen.getByLabelText('Integration name'), { target: { value: 'Docs' } });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await waitFor(() =>
        expect(requests.find((request) => request.method === 'POST')).toMatchObject({
          body: { name: 'Docs', provider: 'drive', integrationFamilyId: google.id },
        }),
      );
    });

    it('asks which family when the owner has several of its key', async () => {
      const first = await familyOf('github');
      const second = await familyOf('github');
      storedFamilies['/api/v1/me/integrationFamilies'] = [first, second];
      renderPage();
      await waitForOwnerListRequest();

      fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
      fireEvent.change(await screen.findByLabelText('Integration name'), {
        target: { value: 'Acme' },
      });
      expect(screen.getByRole('button', { name: 'Connect' }).hasAttribute('disabled')).toBe(true);
      expect(screen.getByRole('option', { name: `${second.name} (GitHub)` })).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Family'), { target: { value: second.id } });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await waitFor(() =>
        expect(requests.find((request) => request.method === 'POST')).toMatchObject({
          body: { name: 'Acme', provider: 'githubOrganization', integrationFamilyId: second.id },
        }),
      );
    });
  });

  it("connect opens the provider's create flow and lists the new integration under it", async () => {
    renderPage();
    await waitForOwnerListRequest();

    fireEvent.click(screen.getByRole('button', { name: 'Connect Slack' }));
    await screen.findByText('Connect Slack');
    fireEvent.change(screen.getByLabelText('Integration name'), {
      target: { value: 'Support workspace' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

    await waitFor(() =>
      expect(within(providerItem('slack')).getByText('Support workspace')).toBeTruthy(),
    );
    expect(requests.find((request) => request.method === 'POST')).toEqual({
      method: 'POST',
      path: '/api/v1/me/integrations',
      body: { name: 'Support workspace', provider: 'slack' },
    });
    await waitFor(() => expect(within(providerItem('slack')).getByText('Connected')).toBeTruthy());
  });

  it('always shows the Custom card, and Add custom creates an integration without a provider', async () => {
    renderPage();
    await waitForOwnerListRequest();

    const custom = within(providerItem('custom'));
    expect(custom.getByText('Custom')).toBeTruthy();
    expect(custom.queryByTestId('integration-row')).toBeNull();

    fireEvent.click(custom.getByRole('button', { name: 'Add custom' }));
    await screen.findByText('Add custom integration');
    fireEvent.change(screen.getByLabelText('Integration name'), {
      target: { value: 'Internal webhook' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(within(providerItem('custom')).getByText('Internal webhook')).toBeTruthy(),
    );
    expect(requests.find((request) => request.method === 'POST')).toEqual({
      method: 'POST',
      path: '/api/v1/me/integrations',
      body: { name: 'Internal webhook', provider: null },
    });
  });

  it("a provider's own connect flow replaces the generic one and refreshes the list", async () => {
    renderPage({
      connectFlows: {
        githubOrganization: ({ onConnected }) => (
          <button type="button" onClick={onConnected}>
            Finish GitHub
          </button>
        ),
      },
    });
    await waitForOwnerListRequest();

    fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
    expect(screen.queryByLabelText('Integration name')).toBeNull();
    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Platform', 'githubOrganization'),
    ];
    fireEvent.click(screen.getByRole('button', { name: 'Finish GitHub' }));

    await waitFor(() =>
      expect(within(providerItem('githubOrganization')).getByText('Platform')).toBeTruthy(),
    );
    expect(screen.queryByRole('button', { name: 'Finish GitHub' })).toBeNull();
  });

  it('connects through the organization when the context is an organization', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    setTenantContextAndStubManagePermission(
      { type: 'organization', organization } as unknown as TenantContext,
      true,
    );
    renderPage();
    await waitForOwnerListRequest();

    fireEvent.click(ownerSection('tenant').getByRole('button', { name: 'Connect Linear' }));
    fireEvent.change(screen.getByLabelText('Integration name'), {
      target: { value: 'Product' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

    await waitFor(() =>
      expect(
        within(providerItem('linear', sectionElement('tenant'))).getByText('Product'),
      ).toBeTruthy(),
    );
    expect(requests.find((request) => request.method === 'POST')?.path).toBe(
      `/api/v1/organization/${organization.id}/integrations`,
    );
  });

  it('deletes an integration from under its provider', async () => {
    stored['/api/v1/me/integrations'] = [await buildStoredIntegrationRow('Old chat', 'slack')];
    renderPage();
    await screen.findByText('Old chat');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Old chat' }));

    await waitForElementToBeRemoved(() => screen.queryByText('Old chat'));
    await waitFor(() =>
      expect(within(providerItem('slack')).getByText('Not connected')).toBeTruthy(),
    );
    const deleted = requests.filter((request) => request.method === 'DELETE');
    expect(deleted).toHaveLength(1);
    expect(deleted[0]?.path).toMatch(/^\/api\/v1\/integration\//);
  });

  it('opens a connect section from its link', async () => {
    renderPage({ entry: '/settings/integrations#connect-slack' });
    fireEvent.change(await screen.findByLabelText('Integration name'), {
      target: { value: 'Linked' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

    await waitFor(() =>
      expect(requests.find((request) => request.method === 'POST')).toEqual({
        method: 'POST',
        path: '/api/v1/me/integrations',
        body: { name: 'Linked', provider: 'slack' },
      }),
    );
  });

  it('offers only the providers that fit the owner each section is for', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    joinOrganization(organization);
    setTenantContextAndStubManagePermission(
      { type: 'organization', organization } as unknown as TenantContext,
      true,
    );
    renderPage({
      providerFitsOwner: (provider, ownerModel) =>
        provider !== 'slack' || ownerModel === 'Organization',
    });
    await waitFor(() => expect(providerItem('slack', sectionElement('tenant'))).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
    expect(providerOrder('member')).not.toContain('slack');
    expect(providerOrder('member')).toContain('linear');
  });

  it('rechecks the active flow once a connect flow finishes', async () => {
    useAppStore.getState().navigation.setFlowId('flow-1');
    const invalidate = spyOn(client, 'invalidateQueries');
    renderPage({
      connectFlows: {
        githubOrganization: ({ onConnected }) => (
          <button type="button" onClick={onConnected}>
            Finish GitHub
          </button>
        ),
      },
    });
    await waitForOwnerListRequest();

    fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish GitHub' }));

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: flowReadQueryKeyFor('flow-1') }),
    );
  });

  it('keeps your membership integrations manageable on a tenant page you cannot manage', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    joinOrganization(organization);
    setTenantContextAndStubManagePermission(
      { type: 'organization', organization } as unknown as TenantContext,
      false,
    );
    renderPage();
    await waitForOwnerListRequest();

    expect(
      ownerSection('tenant')
        .getByRole('button', { name: 'Connect Slack' })
        .hasAttribute('disabled'),
    ).toBe(true);

    fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
    await waitFor(() =>
      expect(
        ownerSection('member')
          .getByRole('button', { name: 'Connect Slack' })
          .hasAttribute('disabled'),
      ).toBe(false),
    );
  });

  it('lists connected providers first, then the rest, then Custom, each once', async () => {
    stored['/api/v1/me/integrations'] = [await buildStoredIntegrationRow('Team chat', 'slack')];
    renderPage();
    await screen.findByText('Team chat');

    const order = providerOrder('user');
    expect(order[0]).toBe('slack');
    expect(order.at(-1)).toBe('custom');
    expect(new Set(order).size).toBe(order.length);
    const slack = within(providerItem('slack'));
    expect(slack.getByText('Connected')).toBeTruthy();
    expect(slack.getByText('Team chat')).toBeTruthy();
  });

  it('connects through your membership from its own link, and through the tenant from the plain one', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    const membershipId = joinOrganization(organization);
    setTenantContextAndStubManagePermission(
      { type: 'organization', organization } as unknown as TenantContext,
      true,
    );
    const seenOwnerModels = new Set<string>();
    const view = renderPage({
      entry: '/settings/integrations#member-connect-linear',
      providerFitsOwner: (_provider, ownerModel) => {
        seenOwnerModels.add(ownerModel);
        return true;
      },
    });
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: `Yours in ${organization.name}`, selected: true }),
      ).toBeTruthy(),
    );
    fireEvent.change(await screen.findByLabelText('Integration name'), {
      target: { value: 'Mine here' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(requests.find((request) => request.method === 'POST')?.path).toBe(
        `/api/v1/organizationUser/${membershipId}/integrations`,
      ),
    );
    expect([...seenOwnerModels].sort()).toEqual(['OrganizationUser']);

    view.unmount();
    requests.length = 0;
    renderPage({ entry: '/settings/integrations#connect-linear' });
    fireEvent.change(await screen.findByLabelText('Integration name'), {
      target: { value: 'Team' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(requests.find((request) => request.method === 'POST')?.path).toBe(
        `/api/v1/organization/${organization.id}/integrations`,
      ),
    );
  });

  it('switches between space and space-membership tabs on a space page', async () => {
    const organization = (await buildOrganization()).entity.__serialize();
    const space = (await buildSpace({ organizationId: organization.id })).entity.__serialize();
    const spaceUserId = '0195f7a2-0000-7000-8000-00000000b002';
    useAppStore.setState((state) => ({
      auth: {
        ...state.auth,
        spaceUsers: {
          [space.id]: {
            id: spaceUserId,
            spaceId: space.id,
            organizationId: organization.id,
            userId: owner.id,
          },
        } as unknown as typeof state.auth.spaceUsers,
      },
    }));
    setTenantContextAndStubManagePermission(
      { type: 'space', organization, space } as unknown as TenantContext,
      true,
    );
    stored[`/api/v1/space/${space.id}/integrations`] = [
      await buildStoredIntegrationRow('Space repo', 'githubOrganization'),
    ];
    stored[`/api/v1/spaceUser/${spaceUserId}/integrations`] = [
      await buildStoredIntegrationRow('My space repo', 'githubOrganization'),
    ];

    renderPage();
    await screen.findByText('Space repo');
    expect(screen.queryByText('My space repo')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: `Yours in ${space.name}` }));
    await screen.findByText('My space repo');
    expect(screen.queryByText('Space repo')).toBeNull();
  });

  it('mounts stateful connect flows as React components without violating hook order', async () => {
    const StatefulConnectFlow = ({ onClose }: { onClose: () => void }) => {
      const [clicks, setClicks] = useState(0);
      return (
        <div>
          <button type="button" onClick={() => setClicks((count) => count + 1)}>
            Stateful flow ({clicks})
          </button>
          <button type="button" onClick={onClose}>
            Close stateful flow
          </button>
        </div>
      );
    };
    renderPage({ connectFlows: { githubOrganization: StatefulConnectFlow } });
    await waitForOwnerListRequest();

    fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
    const action = await screen.findByRole('button', { name: 'Stateful flow (0)' });
    fireEvent.click(action);
    expect(screen.getByRole('button', { name: 'Stateful flow (1)' })).toBeTruthy();
  });

  it('keeps an open connect flow and its state when the list gains that provider', async () => {
    const StatefulConnectFlow = () => {
      const [clicks, setClicks] = useState(0);
      return (
        <button type="button" onClick={() => setClicks((count) => count + 1)}>
          Stateful flow ({clicks})
        </button>
      );
    };
    renderPage({ connectFlows: { githubOrganization: StatefulConnectFlow } });
    await waitForOwnerListRequest();

    fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stateful flow (0)' }));

    stored['/api/v1/me/integrations'] = [
      await buildStoredIntegrationRow('Mid sign-in', 'githubOrganization'),
    ];
    await client.invalidateQueries();
    await screen.findByText('Mid sign-in');

    expect(screen.getByRole('button', { name: 'Stateful flow (1)' })).toBeTruthy();

    const intercept = fetchSpy.getMockImplementation();
    const failIntegrationList = async (input: RequestInfo | URL, init?: RequestInit) =>
      new URL((input as Request).url).pathname === '/api/v1/me/integrations'
        ? Response.json({ error: 'INTERNAL' }, { status: 500 })
        : ((await intercept?.(input, init)) as Response);
    fetchSpy.mockImplementation(
      Object.assign(failIntegrationList, { preconnect: fetch.preconnect }),
    );
    await client.invalidateQueries();
    await screen.findByText('Integrations could not be loaded.');

    expect(screen.getByRole('button', { name: 'Stateful flow (1)' })).toBeTruthy();
  });
});
