/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, mock, test } from 'bun:test';
import type { MeReadManyOrganizationsResponse, MeReadResponse } from '@template/sdk';
import { OrganizationsPage } from '@template/ui/pages/OrganizationsPage';
import { useAppStore } from '@template/ui/store';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

test('deleting an organization asks for its name, then takes it out of the workspaces', async () => {
  const actor = await buildActorInOrganization('owner');
  const { organizationId, me } = actor;
  const [organization] = me.organizations;
  const [organizationUser] = me.organizationUsers;
  if (!organization || !organizationUser) throw new Error('the actor has no organization');
  const rows = [{ ...organization, organizationUser }];
  let isDeleted = false;

  await withPage(
    <OrganizationsPage />,
    {
      actor,
      path: '/organizations',
      routes: {
        'GET /api/v1/me': () =>
          jsonResponse<MeReadResponse>({
            data: isDeleted ? { ...me, organizations: [], organizationUsers: [] } : me,
          }),
        'GET /api/v1/me/organizations': () =>
          jsonResponse<MeReadManyOrganizationsResponse>(
            paginatedBody(isDeleted ? [] : rows, { pageSize: 10 }),
          ),
        [`DELETE /api/v1/organization/${organizationId}`]: () => {
          isDeleted = true;
          return new Response(null, { status: 204 });
        },
      },
    },
    async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Delete Example organization' }));
      const phrase = await screen.findByLabelText('Type Example organization to confirm');
      fireEvent.change(phrase, { target: { value: 'Example organization' } });
      await answerConfirmation('Delete organization');

      await waitFor(() => expect(screen.queryByText('Example organization')).toBeNull());
      await waitFor(() => expect(useAppStore.getState().auth.organizations).toEqual({}));
      expect(isDeleted).toBe(true);
    },
  );
});

test('clicking sortable column headers requests the sorted list and cycles asc, desc, none', async () => {
  const actor = await buildActorInOrganization('owner');
  const [organization] = actor.me.organizations;
  const [organizationUser] = actor.me.organizationUsers;
  if (!organization || !organizationUser) throw new Error('the actor has no organization');
  const requestedOrderBys: (string | null)[] = [];

  await withPage(
    <OrganizationsPage />,
    {
      actor,
      path: '/organizations',
      routes: {
        'GET /api/v1/me': () => jsonResponse<MeReadResponse>({ data: actor.me }),
        'GET /api/v1/me/organizations': (request) => {
          const orderBy = new URL(request.url).searchParams.get('orderBy');
          requestedOrderBys.push(orderBy);
          const label = orderBy ? `Org (${orderBy})` : 'Org (default)';
          return jsonResponse<MeReadManyOrganizationsResponse>(
            paginatedBody([{ ...organization, name: label, organizationUser }], { pageSize: 10 }),
          );
        },
      },
    },
    async () => {
      const nameHeader = await screen.findByRole('button', { name: 'Organization' });
      const joinedHeader = screen.getByRole('button', { name: 'Joined' });

      await screen.findByText('Org (default)');
      expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe('none');

      fireEvent.click(nameHeader);
      await screen.findByText('Org (name:asc)');
      expect(requestedOrderBys).toContain('name:asc');
      expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe('ascending');

      fireEvent.click(nameHeader);
      await screen.findByText('Org (name:desc)');
      expect(requestedOrderBys).toContain('name:desc');
      expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe('descending');

      fireEvent.click(nameHeader);
      await screen.findByText('Org (default)');
      expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe('none');

      fireEvent.click(joinedHeader);
      await screen.findByText('Org (createdAt:asc)');
      expect(requestedOrderBys).toContain('createdAt:asc');
      expect(joinedHeader.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
      expect(nameHeader.closest('th')?.getAttribute('aria-sort')).toBe('none');
    },
  );
});

test('the organization name and the rest of its row open the same dashboard once each', async () => {
  const actor = await buildActorInOrganization('viewer');
  const [organization] = actor.me.organizations;
  const [organizationUser] = actor.me.organizationUsers;
  if (!organization || !organizationUser) throw new Error('the actor has no organization');
  const navigate = mock(async () => {});
  await withPage(
    <OrganizationsPage />,
    {
      actor,
      path: '/organizations',
      routes: {
        'GET /api/v1/me/organizations': () =>
          jsonResponse<MeReadManyOrganizationsResponse>(
            paginatedBody([{ ...organization, organizationUser }], { pageSize: 10 }),
          ),
      },
    },
    async () => {
      useAppStore.getState().navigation.setNavigate(navigate);
      const open = await screen.findByRole('button', { name: organization.name });
      expect(screen.queryByRole('button', { name: 'Delete Example organization' })).toBeNull();
      expect(open.tabIndex).toBe(0);
      fireEvent.click(open);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: { org: organization.id } });
      fireEvent.click(screen.getByText('viewer'));
      expect(navigate).toHaveBeenCalledTimes(2);
    },
  );
});
