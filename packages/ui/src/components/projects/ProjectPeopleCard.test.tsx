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

const grantOn = async (
  projectId: string,
  { userId, organizationId }: Member['organizationUser'],
) => {
  const { entity } = await buildEntitlement({
    resource: 'Project',
    actions: ['operate'],
    sourceModel: 'Project',
    sourceId: projectId,
    sourceProjectId: projectId,
    targetModel: 'OrganizationUser',
    targetUserId: userId,
    targetOrganizationId: organizationId,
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
  const elsewhere = await grantOn(other.id, dana.organizationUser);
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
              paginatedBody([dana, admin], { pageSize: 1000 }),
            ),
          [`POST ${entitlements}`]: async (request) => {
            writes.push(await request.json());
            const added = await grantOn(project.id, dana.organizationUser);
            dana.organizationUser.targetEntitlements = [elsewhere, added];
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
  return { elsewhere, dana, project, withProjectSettings, writes };
};

test('an admin adds a member to one project and removes them, leaving their other access alone', async () => {
  const { dana, elsewhere, project, withProjectSettings, writes } = await setup('owner');
  await withProjectSettings(async () => {
    await screen.findByText('No members added yet.');
    fireEvent.click(screen.getByLabelText('Add a member'));
    const option = await screen.findByRole('option', { name: /Dana Member/ });
    expect(screen.queryByRole('option', { name: /Ada Admin/ })).toBeNull();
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

test('a member does not see who else is on the project', async () => {
  const { withProjectSettings } = await setup('member');
  await withProjectSettings(async () => {
    await screen.findByText('You do not have permission to edit this project.');
    expect(screen.queryByText('People on this project')).toBeNull();
  });
});
