/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { OrganizationReadAuthProviderResponse } from '@template/sdk';
import { OrganizationAuthProvidersPage } from '@template/ui/pages/OrganizationAuthProvidersPage';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';

test('shows the current organization’s auth providers', async () => {
  const actor = await buildActorInOrganization();
  const github = await actor.buildOrganizationAuthProvider('Business login', 'github');
  await withPage(
    <OrganizationAuthProvidersPage />,
    {
      actor,
      path: `/settings/authProviders?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organization/${actor.organizationId}/authProvider`]: () =>
          jsonResponse<OrganizationReadAuthProviderResponse>({
            data: { organization: [github], platform: [] },
          }),
      },
    },
    async () => {
      expect(await screen.findByText('Business login')).toBeDefined();
      expect(screen.getByText('github')).toBeDefined();
    },
  );
});
