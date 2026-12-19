/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, it } from 'bun:test';
import type { OrganizationReadManyUsersResponse } from '@template/sdk';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { buildOrganizationScenario } from '@template/ui/test/organizationFixtures';
import { jsonResponse, pageBody } from '@template/ui/test/responses';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

type Member = OrganizationReadManyUsersResponse['data'][number];
const setup = async (role: Member['organizationUser']['role'] = 'owner') => {
  const actor = await buildOrganizationScenario(role);
  const mallory = await actor.member({ name: 'Mallory Member' });
  const rows = [mallory];
  const show = (run: PageRun, remove?: () => Response) =>
    withPage(
      <OrganizationUsersPage organizationId={actor.organizationId} />,
      {
        actor,
        path: `/users/members?org=${actor.organizationId}`,
        routes: {
          ...(remove && {
            [`DELETE /api/v1/organizationUser/${mallory.organizationUser.id}`]: remove,
          }),
          [`GET /api/v1/organization/${actor.organizationId}/users`]: (request: Request) => {
            expect(request.headers.get('authorization')).toBe('Bearer test-actor');
            return jsonResponse<OrganizationReadManyUsersResponse>(
              pageBody(rows, { pageSize: 10 }),
            );
          },
        },
      },
      run,
    );
  return { mallory, show };
};

it('removes a member using the membership ID, not the user ID', async () => {
  const { mallory, show } = await setup();
  expect(mallory.id).not.toBe(mallory.organizationUser.id);
  let removed = false;
  await show(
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

for (const [role, expected] of [
  ['owner', ['owner', 'admin', 'member', 'viewer']],
  ['admin', ['member', 'viewer']],
  ['member', []],
  ['viewer', []],
] as const) {
  it(`uses the hydrated ${role} permissions to offer member actions`, async () => {
    const { show } = await setup(role);
    await show(async () => {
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
