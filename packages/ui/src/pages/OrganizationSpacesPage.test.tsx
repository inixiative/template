/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { OrganizationReadManySpacesResponse } from '@template/sdk';
import { OrganizationSpacesPage } from '@template/ui/pages/OrganizationSpacesPage';
import { useAppStore } from '@template/ui/store';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen } from '@testing-library/react';

test('the space name is a focusable action that switches to that space', async () => {
  const actor = await buildActorInSpace({ space: 'viewer' });
  const { organizationId, spaceId, me } = actor;
  const [space] = me.spaces;
  if (!space) throw new Error('the actor has no space');
  await withPage(
    <OrganizationSpacesPage organizationId={organizationId} />,
    {
      actor,
      path: `/spaces?org=${organizationId}`,
      routes: {
        [`GET /api/v1/organization/${organizationId}/spaces`]: () =>
          jsonResponse<OrganizationReadManySpacesResponse>(
            paginatedBody([space], { pageSize: 10 }),
          ),
      },
    },
    async () => {
      const open = await screen.findByRole('button', { name: space.name });
      expect(open.tabIndex).toBe(0);
      expect(useAppStore.getState().tenant.context.type).toBe('organization');
      fireEvent.click(open);
      expect(useAppStore.getState().tenant.context).toMatchObject({
        type: 'space',
        space: { id: spaceId },
      });
    },
  );
});
