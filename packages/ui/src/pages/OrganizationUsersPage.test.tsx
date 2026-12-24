/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, it } from 'bun:test';
import type { OrganizationReadManyUsersResponse } from '@template/sdk';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

type Member = OrganizationReadManyUsersResponse['data'][number];
const setup = async (role: Member['organizationUser']['role'] = 'owner') => {
  const actor = await buildActorInOrganization(role);
  const mallory = await actor.buildOrganizationMember('Mallory Member');
  const rows = [mallory];
  const withOrganizationUsersPage = (run: PageRun, remove?: () => Response | Promise<Response>) =>
    withPage(
      <OrganizationUsersPage organizationId={actor.organizationId} />,
      {
        actor,
        path: `/users/members?org=${actor.organizationId}`,
        routes: {
          ...(remove && {
            [`DELETE /api/v1/organizationUser/${mallory.organizationUser.id}`]: remove,
          }),
          [`GET /api/v1/organization/${actor.organizationId}/users`]: () =>
            jsonResponse<OrganizationReadManyUsersResponse>(paginatedBody(rows, { pageSize: 10 })),
        },
      },
      run,
    );
  return { mallory, withOrganizationUsersPage };
};

it('removes a member using the membership ID, not the user ID', async () => {
  const { withOrganizationUsersPage } = await setup();
  let removed = false;
  await withOrganizationUsersPage(
    async () => {
      const row = await screen.findByRole('row', { name: /Mallory Member/ });
      fireEvent.click(within(row).getByRole('button', { name: 'Remove member' }));
      await waitFor(() => expect(removed).toBe(true));
    },
    () => {
      removed = true;
      return new Response(null, { status: 204 });
    },
  );
});

it('drops the member from the list before the server answers', async () => {
  const { withOrganizationUsersPage } = await setup();
  const { promise, resolve } = Promise.withResolvers<Response>();
  await withOrganizationUsersPage(
    async () => {
      const row = await screen.findByRole('row', { name: /Mallory Member/ });
      fireEvent.click(within(row).getByRole('button', { name: 'Remove member' }));
      await waitFor(() => expect(screen.queryByText('Mallory Member')).toBeNull());
      resolve(new Response(null, { status: 204 }));
    },
    () => promise,
  );
});

it('shows when a member joined the organization, not when their account was made', async () => {
  const { mallory, withOrganizationUsersPage } = await setup();
  mallory.createdAt = '2024-04-10T12:00:00.000Z';
  mallory.organizationUser.createdAt = '2026-04-10T12:00:00.000Z';
  await withOrganizationUsersPage(async () => {
    const row = await screen.findByRole('row', { name: /Mallory Member/ });
    expect(row.textContent).toContain('2026');
    expect(row.textContent).not.toContain('2024');
  });
});

for (const [role, expected] of [
  ['owner', ['owner', 'admin', 'member', 'viewer']],
  ['admin', ['member', 'viewer']],
  ['member', []],
  ['viewer', []],
] as const) {
  it(`uses the hydrated ${role} permissions to offer member actions`, async () => {
    const { withOrganizationUsersPage } = await setup(role);
    await withOrganizationUsersPage(async () => {
      await screen.findByText('Mallory Member');
      if (role === 'viewer') expect(screen.queryByLabelText('Remove member')).toBeNull();
      const button = screen.queryByRole('button', { name: /Invite member/ });
      if (!expected.length) {
        expect(button).toBeNull();
        return;
      }
      if (!button) throw new Error('Missing invitation action');
      fireEvent.click(button);
      const select = (await screen.findByLabelText('Role')) as HTMLSelectElement;
      expect(Array.from(select.options, (option) => option.value)).toEqual([...expected]);
    });
  });
}
