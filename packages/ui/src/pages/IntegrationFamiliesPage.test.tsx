/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, mock, test } from 'bun:test';
import type {
  IntegrationFamilyReadManySettingsResponse,
  IntegrationFamilyReadResponse,
  MeCreateIntegrationFamilyResponse,
  MeCreateIntegrationResponse,
  MeReadManyIntegrationFamiliesResponse,
  MeReadManyIntegrationsResponse,
  SettingInfoResponse,
} from '@template/sdk';
import { IntegrationFamiliesPage } from '@template/ui/pages/IntegrationFamiliesPage';
import { IntegrationFamilyPage } from '@template/ui/pages/IntegrationFamilyPage';
import { useAppStore } from '@template/ui/store';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildIntegrationFamilyRecord } from '@template/ui/test/buildIntegrationFamilyRecord';
import { buildIntegrationSummaryRecord } from '@template/ui/test/buildIntegrationSummaryRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

const path = '/settings/integrations/families';
const family = (userId: string, name: string) =>
  buildIntegrationFamilyRecord({ key: 'github', name, ownerModel: 'User', userId });
const makeFamilyListHandler = (rows: MeReadManyIntegrationFamiliesResponse['data']) => () =>
  jsonResponse<MeReadManyIntegrationFamiliesResponse>(paginatedBody(rows, { pageSize: 1000 }));

test('opening the second family with the same key navigates to its own ID', async () => {
  const actor = await buildActorInOrganization();
  const { organizationId } = actor;
  const [organization] = actor.me.organizations;
  const [membership] = actor.me.organizationUsers;
  const teamFamily = (name: string) =>
    buildIntegrationFamilyRecord({
      key: 'github',
      name,
      ownerModel: 'Organization',
      organizationId,
    });
  const rows = [await teamFamily('Work'), await teamFamily('Contractors')];
  await withPage(
    <IntegrationFamiliesPage />,
    {
      actor,
      path: `${path}?org=${organizationId}`,
      routes: {
        [`GET /api/v1/organization/${organizationId}/integrationFamilies`]:
          makeFamilyListHandler(rows),
        [`GET /api/v1/organizationUser/${membership.id}/integrationFamilies`]:
          makeFamilyListHandler([]),
      },
    },
    async () => {
      await screen.findByText('Contractors (GitHub)');
      const section = within(
        screen.getByRole('region', { name: `${organization.name}'s families` }),
      );
      const open = section.getAllByRole('button', { name: 'Open' });
      expect(open).toHaveLength(2);
      const navigate = mock(async () => {});
      useAppStore.getState().navigation.setNavigate(navigate);
      fireEvent.click(open[1]);
      expect(navigate).toHaveBeenCalledWith({
        to: `${path}/${rows[1].id}`,
        search: { org: organizationId },
      });
    },
  );
});

test('the chosen family appears after creation', async () => {
  const actor = await buildActor();
  const rows: MeReadManyIntegrationFamiliesResponse['data'] = [];
  let isNameTaken = true;
  await withPage(
    <IntegrationFamiliesPage />,
    {
      actor,
      path,
      routes: {
        'GET /api/v1/me/integrationFamilies': makeFamilyListHandler(rows),
        'POST /api/v1/me/integrationFamilies': async (request) => {
          expect(await request.json()).toEqual({ key: 'github', name: 'Acme org' });
          if (isNameTaken) {
            return Response.json({ message: 'That name is taken' }, { status: 409 });
          }
          rows.push(await family(actor.me.id, 'Acme org'));
          return jsonResponse<MeCreateIntegrationFamilyResponse>({ data: rows[0] }, 201);
        },
      },
    },
    async () => {
      await screen.findByText('No families set up yet.');
      fireEvent.change(screen.getByLabelText('Family'), { target: { value: 'github' } });
      const button = screen.getByRole('button', { name: 'Set up family' });
      expect(button.hasAttribute('disabled')).toBe(true);
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Acme org' } });
      fireEvent.click(button);
      expect((await screen.findByRole('alert')).textContent).toBe('That name is taken');
      isNameTaken = false;
      fireEvent.click(button);
      await screen.findByText('Acme org (GitHub)');
      expect(rows).toHaveLength(1);
    },
  );
});

test('a family reads its own settings, counts its products and connects a new product', async () => {
  const actor = await buildActor();
  const current = await family(actor.me.id, 'Acme GitHub');
  const endpoint = `/api/v1/integrationFamily/${current.id}`;
  const member = (name: string, provider: 'githubUser' | 'githubOrganization') =>
    buildIntegrationSummaryRecord({
      name,
      provider,
      ownerModel: 'User',
      userId: actor.me.id,
      integrationFamilyId: current.id,
    });
  const members = [await member('Me', 'githubUser'), await member('Me at work', 'githubUser')];
  let settingsRead = false;
  let isNameTaken = true;
  const { promise: membersHeld, resolve: releaseMembers } = Promise.withResolvers<void>();
  await withPage(
    <IntegrationFamilyPage integrationFamilyId={current.id} />,
    {
      actor,
      path: `${path}/${current.id}`,
      routes: {
        [`GET ${endpoint}`]: () => jsonResponse<IntegrationFamilyReadResponse>({ data: current }),
        'GET /api/v1/setting/info': () =>
          jsonResponse<SettingInfoResponse>({
            data: {
              guide: {},
              types: {
                trees: {
                  IntegrationFamily: {
                    __read: 'read',
                    __manage: 'manage',
                    general: {
                      __label: 'General',
                      syncEnabled: { valueType: 'boolean', label: 'Family sync' },
                    },
                  },
                },
              },
            },
          }),
        [`GET ${endpoint}/settings`]: () => {
          settingsRead = true;
          return jsonResponse<IntegrationFamilyReadManySettingsResponse>({ data: [] });
        },
        'GET /api/v1/me/integrations': async (_, url) => {
          expect(url.searchParams.get('searchFields[integrationFamilyId][equals]')).toBe(
            current.id,
          );
          await membersHeld;
          return jsonResponse<MeReadManyIntegrationsResponse>(
            paginatedBody(members, { pageSize: 1000 }),
          );
        },
        'POST /api/v1/me/integrations': async (request) => {
          expect(await request.json()).toEqual({
            name: 'Acme',
            provider: 'githubOrganization',
            integrationFamilyId: current.id,
          });
          if (isNameTaken) {
            return Response.json({ message: 'That name is taken' }, { status: 409 });
          }
          const added = await member('Acme', 'githubOrganization');
          members.push(added);
          return jsonResponse<MeCreateIntegrationResponse>({ data: added }, 201);
        },
      },
    },
    async () => {
      await waitFor(() => {
        const label = screen.queryByText('Family sync');
        if (!label || label.closest('[inert]')) throw new Error('Waiting for family settings');
      });
      expect(settingsRead).toBe(true);
      screen.getByText('Acme GitHub');
      screen.getByText('Family settings');
      const products = within(screen.getByRole('list', { name: 'Products in this family' }));
      expect(products.getAllByRole('listitem')).toHaveLength(2);
      const githubUser = screen.getByTestId('integration-family-product-githubUser');
      const githubOrganization = screen.getByTestId(
        'integration-family-product-githubOrganization',
      );
      expect(githubUser.title).toBe('GitHub user');
      releaseMembers();
      await within(githubUser).findByText('2');
      expect(githubOrganization.title).toBe('GitHub organization: not connected');
      expect(githubUser.dataset.active).toBe('true');
      expect(githubOrganization.dataset.active).toBe('false');
      expect(githubOrganization.textContent).toBe('');
      fireEvent.click(screen.getByRole('button', { name: 'Add GitHub organization' }));
      fireEvent.change(screen.getByLabelText('Integration name'), { target: { value: 'Acme' } });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
      expect((await screen.findByRole('alert')).textContent).toBe('That name is taken');
      isNameTaken = false;
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await waitFor(() => expect(githubOrganization.dataset.active).toBe('true'));
      expect(members).toHaveLength(3);
    },
  );
});

test('a missing family gives a clear message', async () => {
  const actor = await buildActor();
  const id = '0195f7a2-0000-7000-8000-00000000f001';
  await withPage(
    <IntegrationFamilyPage integrationFamilyId={id} />,
    {
      actor,
      path: `${path}/${id}`,
      routes: {
        [`GET /api/v1/integrationFamily/${id}`]: () =>
          Response.json({ message: 'Not found' }, { status: 404 }),
      },
    },
    async () => {
      await screen.findByText(
        'This integration family could not be loaded or you do not have permission to view it.',
      );
    },
  );
});
