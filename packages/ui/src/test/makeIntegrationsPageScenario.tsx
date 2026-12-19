/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect } from 'bun:test';
import type { IntegrationOwnerModel } from '@template/db';
import type {
  BatchExecuteData,
  IntegrationReadManyProjectIntegrationsResponse,
  MeCreateIntegrationData,
  MeCreateIntegrationResponse,
  MeReadManyIntegrationFamiliesResponse,
  MeReadManyIntegrationsResponse,
  SettingInfoResponse,
} from '@template/sdk';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import {
  type IntegrationConnectFlows,
  IntegrationsPage,
  type ProviderFitsOwner,
} from '@template/ui/pages/IntegrationsPage';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import {
  buildIntegrationFamilySummary,
  buildIntegrationSummary,
} from '@template/ui/test/integrationFixtures';
import type { buildUserScenario } from '@template/ui/test/organizationFixtures';
import { jsonResponse, pageBody } from '@template/ui/test/responses';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { waitFor } from '@testing-library/react';
import { omit } from 'lodash-es';

type ListRequest = { method: 'GET'; path: string; page: number; pageSize: number };
type ApiRequest = ListRequest | { method: 'POST' | 'DELETE'; path: string; body?: unknown };

type ProjectIntegrationPage = {
  rows: IntegrationReadManyProjectIntegrationsResponse['data'];
  total?: number;
};

type RenderPageOptions = {
  connectFlows?: IntegrationConnectFlows;
  providerFitsOwner?: ProviderFitsOwner;
  hash?: string;
  createFor?: IntegrationOwnerModel;
  deleteId?: string;
  personal?: boolean;
};
export const makeIntegrationsPageScenario = ({
  me,
}: Awaited<ReturnType<typeof buildUserScenario>>) => {
  const [organization] = me.organizations;
  const [space] = me.spaces;
  const userId = me.id;
  const organizationId = organization?.id;
  const spaceId = space?.id;
  const membershipId = me.organizationUsers[0]?.id;
  const spaceUserId = me.spaceUsers[0]?.id;
  const owners = {
    User: { path: 'me', userId },
    Organization: { path: organizationId && `organization/${organizationId}`, organizationId },
    OrganizationUser: {
      path: membershipId && `organizationUser/${membershipId}`,
      organizationId,
      userId,
    },
    Space: { path: spaceId && `space/${spaceId}`, organizationId, spaceId },
    SpaceUser: { path: spaceUserId && `spaceUser/${spaceUserId}`, organizationId, spaceId, userId },
  };

  const buildIntegration = (
    name: string,
    provider: IntegrationProvider | null,
    ownerModel: IntegrationOwnerModel = 'User',
    integrationFamilyId?: string,
  ) => {
    const owner = omit(owners[ownerModel], 'path');
    return buildIntegrationSummary({ name, provider, ownerModel, ...owner, integrationFamilyId });
  };
  type Row = MeReadManyIntegrationsResponse['data'][number];
  const integrationsByOwner: Partial<Record<IntegrationOwnerModel, Row[]>> = {};
  const families: Partial<
    Record<IntegrationOwnerModel, MeReadManyIntegrationFamiliesResponse['data']>
  > = {};
  const addFamily = async (
    key: 'google' | 'github',
    ownerModel: IntegrationOwnerModel = 'User',
  ) => {
    const family = await buildIntegrationFamilySummary({
      key,
      ownerModel,
      ...omit(owners[ownerModel], 'path'),
    });
    families[ownerModel] ??= [];
    families[ownerModel].push(family);
    return family;
  };
  const storedProjectIntegrations: Record<string, ProjectIntegrationPage> = {};
  const batchRequests: BatchExecuteData['body']['requests'] = [];
  const requests: ApiRequest[] = [];
  const listRequests = () =>
    requests.filter((request): request is ListRequest => request.method === 'GET');

  const projectIntegrationPaths = new Set<string>();
  const handleBatch = async (request: Request) => {
    const payload = (await request.json()) as BatchExecuteData['body'];
    expect(payload.requests).toHaveLength(1);
    const round = payload.requests?.[0] ?? [];
    batchRequests.push(round);
    const responses = round.map((item) => {
      const itemPath = item.path.split('?')[0] ?? item.path;

      if (item.method !== 'GET' || !projectIntegrationPaths.has(itemPath))
        throw new Error(`Unexpected batch entry ${item.path}`);
      const entry = storedProjectIntegrations[itemPath];
      const rows = entry?.rows ?? [];
      const total = entry?.total ?? rows.length;
      return { status: 200, body: pageBody(rows, { page: 1, pageSize: 100, total }) };
    });
    return batchExecuteResponse(responses);
  };

  const buildRoutes = ({ createFor, deleteId }: RenderPageOptions) => {
    projectIntegrationPaths.clear();
    const routes: Parameters<typeof withPage>[1]['routes'] = {
      'GET /api/v1/setting/info': () => {
        return jsonResponse<SettingInfoResponse>({
          data: {
            guide: {},
            types: { trees: { Integration: { __read: 'read', __manage: 'manage' } } },
          },
        });
      },
      'POST /api/v1/batch/execute': handleBatch,
    };
    for (const owner of Object.keys(owners) as IntegrationOwnerModel[]) {
      const prefix = owners[owner].path;
      if (!prefix) continue;
      const path = `/api/v1/${prefix}/integrations`;
      routes[`GET /api/v1/${prefix}/integrationFamilies`] = () => {
        return jsonResponse<MeReadManyIntegrationFamiliesResponse>(
          pageBody(families[owner] ?? [], { pageSize: 1000 }),
        );
      };
      routes[`GET ${path}`] = (_, url) => {
        const page = Number(url.searchParams.get('page') ?? 1);
        const pageSize = Number(url.searchParams.get('pageSize') ?? 100);
        requests.push({ method: 'GET', path, page, pageSize });
        expect(page).toBe(1);
        const data = integrationsByOwner[owner] ?? [];
        expect(data.length).toBeLessThanOrEqual(pageSize);
        for (const row of data)
          projectIntegrationPaths.add(`/api/v1/integration/${row.id}/projectIntegrations`);
        return jsonResponse<MeReadManyIntegrationsResponse>(pageBody(data, { pageSize }));
      };
      if (createFor === owner)
        routes[`POST ${path}`] = async (request) => {
          const body = (await request.json()) as MeCreateIntegrationData['body'];
          requests.push({ method: 'POST', path, body });
          const integration = await buildIntegration(
            body.name,
            body.provider ?? null,
            owner,
            body.integrationFamilyId ?? undefined,
          );
          integrationsByOwner[owner] = [...(integrationsByOwner[owner] ?? []), integration];
          return jsonResponse<MeCreateIntegrationResponse>({ data: integration }, 201);
        };
      for (const item of integrationsByOwner[owner] ?? []) {
        if (item.id !== deleteId) continue;
        const endpoint = `/api/v1/integration/${item.id}`;
        routes[`DELETE ${endpoint}`] = () => {
          requests.push({ method: 'DELETE', path: endpoint });
          integrationsByOwner[owner] = integrationsByOwner[owner]?.filter(
            (other) => other.id !== item.id,
          );
          return new Response(null, { status: 204 });
        };
      }
    }
    return routes;
  };
  const showPage = async (run: PageRun, options: RenderPageOptions = {}) => {
    const { connectFlows, providerFitsOwner, hash = '', personal = false } = options;
    const search = new URLSearchParams();
    if (!personal && organizationId) search.set('org', organizationId);
    if (!personal && spaceId) search.set('space', spaceId);

    await withPage(
      <IntegrationsPage connectFlows={connectFlows} providerFitsOwner={providerFitsOwner} />,
      {
        actor: { me },
        path: `/settings/integrations${search.size ? `?${search}` : ''}${hash}`,
        routes: buildRoutes(options),
      },
      async (controls) => {
        await waitFor(() => expect(listRequests().length).toBeGreaterThan(0));
        await run(controls);
        await waitFor(() => expect(controls.client.isFetching()).toBe(0));
      },
    );
  };
  return {
    showPage,
    buildIntegration,
    integrationsByOwner,
    requests,
    storedProjectIntegrations,
    batchRequests,
    addFamily,
    listRequests,
  };
};
