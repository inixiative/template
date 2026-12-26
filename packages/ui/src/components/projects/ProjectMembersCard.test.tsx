/**
 * @atlas
 * @kind test
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import { buildEntitlement } from '@template/db/test';
import type {
  OrganizationReadManyUsersResponse,
  OrganizationUserCreateManyEntitlementsResponse,
  ProjectReadManySettingsResponse,
  ProjectReadResponse,
  SettingInfoResponse,
} from '@template/sdk';
import { ProjectDetailPage } from '@template/ui/pages/ProjectDetailPage';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

type Member = OrganizationReadManyUsersResponse['data'][number];

const buildProjectEntitlement = async (
  projectId: string,
  { userId, organizationId }: Pick<Member['organizationUser'], 'userId' | 'organizationId'>,
  action: 'read' | 'operate' | 'manage' = 'operate',
  overrides: Record<string, unknown> = {},
) => {
  const { entity } = await buildEntitlement({
    resource: 'Project',
    actions: [action],
    sourceModel: 'Project',
    sourceId: projectId,
    sourceProjectId: projectId,
    targetModel: 'OrganizationUser',
    targetUserId: userId,
    targetOrganizationId: organizationId,
    ...overrides,
  });
  return entity.__serialize() as Member['organizationUser']['targetEntitlements'][number];
};

const setup = async (role: Member['organizationUser']['role']) => {
  const actor = await buildActorInOrganization(role);
  const project = await buildProjectRecord('Atlas', {
    ownerModel: 'Organization',
    organizationId: actor.organizationId,
  });
  const other = await buildProjectRecord('Beacon', {
    ownerModel: 'Organization',
    organizationId: actor.organizationId,
  });
  const dana = await actor.buildOrganizationMember('Dana Member');
  const admin = await actor.buildOrganizationMember('Ada Admin');
  admin.organizationUser.role = 'admin';
  const unnamed = { ...(await actor.buildOrganizationMember('Unnamed')), name: null };
  const elsewhere = await buildProjectEntitlement(other.id, dana.organizationUser);
  dana.organizationUser.targetEntitlements = [elsewhere];
  const entitlements = `/api/v1/organizationUser/${dana.organizationUser.id}/entitlements`;
  const writes: unknown[] = [];
  const withProjectSettings = (run: PageRun) =>
    withPage(
      <ProjectDetailPage projectId={project.id} view="settings" />,
      {
        actor,
        path: `/projects/${project.id}/settings?org=${actor.organizationId}`,
        routes: {
          [`GET /api/v1/project/${project.id}`]: () =>
            jsonResponse<ProjectReadResponse>({ data: project }),
          [`GET /api/v1/project/${project.id}/settings`]: () =>
            jsonResponse<ProjectReadManySettingsResponse>({ data: [] }),
          'GET /api/v1/setting/info': () =>
            jsonResponse<SettingInfoResponse>({ data: { guide: {}, types: { trees: {} } } }),
          [`GET /api/v1/organization/${actor.organizationId}/users`]: () =>
            jsonResponse<OrganizationReadManyUsersResponse>(
              paginatedBody([dana, admin, unnamed], { pageSize: 1000 }),
            ),
          [`POST ${entitlements}`]: async (request) => {
            writes.push(await request.json());
            const added = await buildProjectEntitlement(project.id, dana.organizationUser);
            dana.organizationUser.targetEntitlements = [
              ...dana.organizationUser.targetEntitlements,
              added,
            ];
            return jsonResponse<OrganizationUserCreateManyEntitlementsResponse>(
              { data: dana.organizationUser.targetEntitlements },
              201,
            );
          },
          [`DELETE ${entitlements}`]: async (request) => {
            const removed = (await request.json()) as string[];
            writes.push(removed.length);
            dana.organizationUser.targetEntitlements =
              dana.organizationUser.targetEntitlements.filter(({ id }) => !removed.includes(id));
            return new Response(null, { status: 204 });
          },
        },
      },
      run,
    );
  return { actor, elsewhere, dana, project, unnamed, withProjectSettings, writes };
};

test('an admin adds a member to one project and removes them, leaving their other access alone', async () => {
  const { dana, elsewhere, project, unnamed, withProjectSettings, writes } = await setup('owner');
  await withProjectSettings(async () => {
    await screen.findByText('No members added yet.');
    fireEvent.click(screen.getByLabelText('Add a member'));
    const option = await screen.findByRole('option', { name: /Dana Member/ });
    expect(screen.queryByRole('option', { name: /Ada Admin/ })).toBeNull();
    expect(screen.getByRole('option', { name: unnamed.email })).toBeDefined();
    fireEvent.click(option);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const remove = await screen.findByRole('button', {
      name: 'Remove Dana Member from this project',
    });
    expect(writes).toEqual([
      [{ resource: 'Project', actions: ['operate'], sourceModel: 'Project', sourceId: project.id }],
    ]);
    fireEvent.click(remove);
    await screen.findByText('No members added yet.');
    await waitFor(() => expect(writes[1]).toBe(1));
    expect(dana.organizationUser.targetEntitlements).toEqual([elsewhere]);
  });
});

test('read-only and conditional grants on the project are left alone when adding and removing operate access', async () => {
  const { dana, elsewhere, project, withProjectSettings, writes } = await setup('owner');
  const readOnly = await buildProjectEntitlement(project.id, dana.organizationUser, 'read');
  const conditional = await buildProjectEntitlement(project.id, dana.organizationUser, 'operate', {
    where: { field: 'name', operator: 'equals', value: 'Atlas' },
  });
  dana.organizationUser.targetEntitlements = [elsewhere, readOnly, conditional];
  await withProjectSettings(async () => {
    await screen.findByText('No members added yet.');
    fireEvent.click(screen.getByLabelText('Add a member'));
    fireEvent.click(await screen.findByRole('option', { name: /Dana Member/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const remove = await screen.findByRole('button', {
      name: 'Remove Dana Member from this project',
    });
    fireEvent.click(remove);
    await screen.findByText('No members added yet.');
    await waitFor(() => expect(writes[1]).toBe(1));
    expect(dana.organizationUser.targetEntitlements).toEqual([elsewhere, readOnly, conditional]);
  });
});

test('a member does not see who else is on the project', async () => {
  const { withProjectSettings } = await setup('member');
  await withProjectSettings(async () => {
    await screen.findByText('You do not have permission to edit this project.');
    expect(screen.queryByText('Members added to this project')).toBeNull();
  });
});

test('a member who manages only this project is not offered members they may not change', async () => {
  const { actor, project, withProjectSettings } = await setup('member');
  const [membership] = actor.me.organizationUsers;
  membership.targetEntitlements = [await buildProjectEntitlement(project.id, membership, 'manage')];
  await withProjectSettings(async () => {
    await screen.findByRole('button', { name: 'Save details' });
    expect(screen.queryByText('Members added to this project')).toBeNull();
  });
});
