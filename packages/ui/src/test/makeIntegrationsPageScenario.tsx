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
import type {
  IntegrationConnectFlows,
  ProviderFitsOwner,
} from '@template/ui/components/integrations/integrationConnectFlows';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import type { IntegrationSummaryRecord } from '@template/ui/lib/projectContextQueries';
import { IntegrationsPage } from '@template/ui/pages/IntegrationsPage';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import type { buildActor } from '@template/ui/test/buildActor';
import { buildIntegrationFamilyRecord } from '@template/ui/test/buildIntegrationFamilyRecord';
import { buildIntegrationSummaryRecord } from '@template/ui/test/buildIntegrationSummaryRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { waitFor } from '@testing-library/react';
import { omit } from 'es-toolkit';

type ListRequest = { method: 'GET'; path: string; page: number; pageSize: number };
type ApiRequest = ListRequest | { method: 'POST' | 'DELETE'; path: string; body?: unknown };

type IntegrationsPageOptions = {
  connectFlows?: IntegrationConnectFlows;
  providerFitsOwner?: ProviderFitsOwner;
  hash?: string;
  personal?: boolean;
  rejectCreate?: boolean;
};
export const makeIntegrationsPageScenario = ({ me }: Awaited<ReturnType<typeof buildActor>>) => {
  const [organization] = me.organizations;
  const [space] = me.spaces;
  const userId = me.id;
  const organizationId = organization?.id;
  const spaceId = space?.id;
  const organizationUserId = me.organizationUsers[0]?.id;
  const spaceUserId = me.spaceUsers[0]?.id;
  const owners = {
    User: { path: 'me', userId },
    Organization: { path: organizationId && `organization/${organizationId}`, organizationId },
    OrganizationUser: {
      path: organizationUserId && `organizationUser/${organizationUserId}`,
      organizationId,
      userId,
    },
    Space: { path: spaceId && `space/${spaceId}`, organizationId, spaceId },
    SpaceUser: { path: spaceUserId && `spaceUser/${spaceUserId}`, organizationId, spaceId, userId },
  };

  const buildIntegrationForOwner = (
    name: string,
    provider: IntegrationProvider | null,
    ownerModel: IntegrationOwnerModel = 'User',
    integrationFamily?: IntegrationSummaryRecord['integrationFamily'],
  ) => {
    const owner = omit(owners[ownerModel], ['path']);
    return buildIntegrationSummaryRecord({
      name,
      provider,
      ownerModel,
      ...owner,
      integrationFamily,
    });
  };
  type Row = MeReadManyIntegrationsResponse['data'][number];
  const integrationsByOwner: Partial<Record<IntegrationOwnerModel, Row[]>> = {};
  const integrationFamiliesByOwner: Partial<
    Record<IntegrationOwnerModel, MeReadManyIntegrationFamiliesResponse['data']>
  > = {};
  const addIntegrationFamily = async (
    key: 'google' | 'github',
    ownerModel: IntegrationOwnerModel = 'User',
  ) => {
    const family = await buildIntegrationFamilyRecord({
      key,
      ownerModel,
      ...omit(owners[ownerModel], ['path']),
    });
    integrationFamiliesByOwner[ownerModel] ??= [];
    integrationFamiliesByOwner[ownerModel].push(family);
    return family;
  };
  const projectIntegrationsByPath: Record<
    string,
    { rows: IntegrationReadManyProjectIntegrationsResponse['data']; total?: number }
  > = {};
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
      const entry = projectIntegrationsByPath[itemPath];
      const rows = entry?.rows ?? [];
      const total = entry?.total ?? rows.length;
      return { status: 200, body: paginatedBody(rows, { page: 1, pageSize: 100, total }) };
    });
    return batchExecuteResponse(responses);
  };

  const buildRoutes = (rejectCreate: boolean) => {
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
          paginatedBody(integrationFamiliesByOwner[owner] ?? [], { pageSize: 1000 }),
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
        return jsonResponse<MeReadManyIntegrationsResponse>(paginatedBody(data, { pageSize }));
      };
      routes[`POST ${path}`] = async (request) => {
        const body = (await request.json()) as MeCreateIntegrationData['body'];
        requests.push({ method: 'POST', path, body });
        if (rejectCreate) return Response.json({ message: 'Already taken' }, { status: 409 });
        const integration = await buildIntegrationForOwner(
          body.name,
          body.provider ?? null,
          owner,
          integrationFamiliesByOwner[owner]?.find(({ id }) => id === body.integrationFamilyId),
        );
        integrationsByOwner[owner] = [...(integrationsByOwner[owner] ?? []), integration];
        return jsonResponse<MeCreateIntegrationResponse>({ data: integration }, 201);
      };
      for (const item of integrationsByOwner[owner] ?? []) {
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
  const withIntegrationsPage = async (run: PageRun, options: IntegrationsPageOptions = {}) => {
    const {
      connectFlows,
      providerFitsOwner,
      hash = '',
      personal = false,
      rejectCreate = false,
    } = options;
    const search = new URLSearchParams();
    if (!personal && organizationId) search.set('org', organizationId);
    if (!personal && spaceId) search.set('space', spaceId);

    await withPage(
      <IntegrationsPage connectFlows={connectFlows} providerFitsOwner={providerFitsOwner} />,
      {
        actor: { me },
        path: `/settings/integrations${search.size ? `?${search}` : ''}${hash}`,
        routes: buildRoutes(rejectCreate),
      },
      async (controls) => {
        await waitFor(() => expect(listRequests().length).toBeGreaterThan(0));
        await run(controls);
      },
    );
  };
  return {
    withIntegrationsPage,
    buildIntegrationForOwner,
    integrationsByOwner,
    requests,
    projectIntegrationsByPath,
    batchRequests,
    addIntegrationFamily,
    listRequests,
  };
};
