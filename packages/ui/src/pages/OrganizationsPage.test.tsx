/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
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
