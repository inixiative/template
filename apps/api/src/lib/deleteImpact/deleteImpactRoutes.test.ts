import { afterEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import {
  ArtifactKind,
  ArtifactOwnerModel,
  InquiryResourceModel,
  InquiryStatus,
  Role,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createArtifact,
  createArtifactPlacement,
  createInquiry,
  createIntegration,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createResourceBinding,
  createSegment,
  createSpace,
  createSpaceUser,
  createToken,
  storeEntitlements,
} from '@template/db/test';
import type { DeleteImpact } from '#/lib/deleteImpact/deleteImpactSchema';
import { artifactRouter } from '#/modules/artifact';
import { fetchOwnerRootArtifactOrThrow } from '#/modules/artifact/services/artifactOwner';
import { integrationRouter } from '#/modules/integration';
import { projectRouter } from '#/modules/project';
import { segmentRouter } from '#/modules/segment';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const mount = [
  (app: ReturnType<typeof createTestApp>['app']) => app.route('/api/v1/project', projectRouter),
  (app: ReturnType<typeof createTestApp>['app']) => app.route('/api/v1/segment', segmentRouter),
  (app: ReturnType<typeof createTestApp>['app']) => app.route('/api/v1/artifact', artifactRouter),
  (app: ReturnType<typeof createTestApp>['app']) =>
    app.route('/api/v1/integration', integrationRouter),
];

const acmeEmailRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

describe('GET /api/v1/{project,segment,artifact,integration}/{id}/deleteImpact', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('Project & Integration routes return 200 for authorized managers and 403 for read-only members', async () => {
    const { entity: ownerMember, context } = await createOrganizationUser({ role: Role.owner });
    const { entity: viewerMember, context: viewerContext } = await createOrganizationUser(
      { role: Role.viewer },
      { organization: context.organization },
    );

    const { entity: project } = await createProject(
      { ownerModel: 'Organization', readAccess: 'tenant' },
      { organization: context.organization },
    );
    const { entity: integration } = await createIntegration(
      { ownerModel: 'Organization' },
      { organization: context.organization },
    );
    await createProjectIntegration({}, { project, integration });
    await createToken({ ownerModel: 'Integration' }, { integration });
    await createInquiry({
      sourceModel: InquiryResourceModel.Project,
      sourceProjectId: project.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: context.user.id,
      status: InquiryStatus.sent,
    });

    const ownerApp = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [ownerMember],
      mount,
    });
    const viewerApp = createTestApp({
      mockUser: viewerContext.user,
      mockOrganizationUsers: [viewerMember],
      mount,
    });

    const projectRes = await ownerApp.fetch(get(`/api/v1/project/${project.id}/deleteImpact`));
    expect(projectRes.status).toBe(200);
    expect((await parseSuccessBody<DeleteImpact>(projectRes)).data).toEqual({
      removed: { ProjectIntegration: 1 },
      closed: { Inquiry: 1 },
      degraded: {},
      references: {},
    });

    const integrationRes = await ownerApp.fetch(
      get(`/api/v1/integration/${integration.id}/deleteImpact`),
    );
    expect(integrationRes.status).toBe(200);
    expect((await parseSuccessBody<DeleteImpact>(integrationRes)).data).toEqual({
      removed: { ProjectIntegration: 1, Token: 1 },
      closed: {},
      degraded: {},
      references: {},
    });

    expect((await viewerApp.fetch(get(`/api/v1/project/${project.id}/deleteImpact`))).status).toBe(
      403,
    );
    expect(
      (await viewerApp.fetch(get(`/api/v1/integration/${integration.id}/deleteImpact`))).status,
    ).toBe(403);
  });

  it('Project route enforces narrow entitlement scope: read/operate are 403, delete on A allows A and denies B', async () => {
    const { context } = await createOrganizationUser({ role: Role.owner });
    const { entity: projectA } = await createProject(
      { ownerModel: 'Organization' },
      { organization: context.organization },
    );
    const { entity: projectB } = await createProject(
      { ownerModel: 'Organization' },
      { organization: context.organization },
    );

    const { entity: readOnlyToken } = await createToken(
      { ownerModel: 'Organization', role: Role.viewer },
      { organization: context.organization },
    );
    const readOnlyGrants = await storeEntitlements({ model: 'Token', row: readOnlyToken }, [
      {
        resource: 'Project',
        actions: ['read', 'operate'],
        sourceModel: 'Project',
        sourceId: projectA.id,
      },
    ]);

    const { entity: deleteAToken } = await createToken(
      { ownerModel: 'Organization', role: Role.viewer },
      { organization: context.organization },
    );
    const deleteAGrants = await storeEntitlements({ model: 'Token', row: deleteAToken }, [
      {
        resource: 'Project',
        actions: ['delete'],
        sourceModel: 'Project',
        sourceId: projectA.id,
      },
    ]);

    const tokenRelations = {
      user: null,
      organization: context.organization,
      organizationUser: null,
      space: null,
      spaceUser: null,
      integration: null,
    };
    const readOnlyApp = createTestApp({
      mockToken: { ...readOnlyToken, ...tokenRelations, targetEntitlements: readOnlyGrants },
      mount,
    });
    const deleteAApp = createTestApp({
      mockToken: { ...deleteAToken, ...tokenRelations, targetEntitlements: deleteAGrants },
      mount,
    });

    expect(
      (await readOnlyApp.fetch(get(`/api/v1/project/${projectA.id}/deleteImpact`))).status,
    ).toBe(403);
    expect(
      (await deleteAApp.fetch(get(`/api/v1/project/${projectA.id}/deleteImpact`))).status,
    ).toBe(200);
    expect(
      (await deleteAApp.fetch(get(`/api/v1/project/${projectB.id}/deleteImpact`))).status,
    ).toBe(403);
  });

  it('Segment route requires manage permission and reports transitive degraded segments', async () => {
    const { entity: ownerMember, context } = await createOrganizationUser({ role: Role.owner });
    const { entity: space } = await createSpace({}, { organization: context.organization });
    const { entity: viewerOrganizationUser, context: viewerContext } = await createOrganizationUser(
      { role: Role.viewer },
      { organization: context.organization },
    );
    const { entity: viewerSpaceUser } = await createSpaceUser(
      { role: Role.viewer },
      {
        organization: context.organization,
        organizationUser: viewerOrganizationUser,
        space,
        user: viewerContext.user,
      },
    );

    const { entity: segmentA } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    await createSegment(
      {
        ownerModel: 'Space',
        conditions: {
          field: 'segmentMembers',
          arrayOperator: 'any',
          condition: { field: 'segment.id', operator: Operator.equals, value: segmentA.id },
        },
      },
      { space },
    );

    const ownerApp = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [ownerMember],
      mount,
    });
    const viewerApp = createTestApp({
      mockUser: viewerContext.user,
      mockOrganizationUsers: [viewerOrganizationUser],
      mockSpaceUsers: [viewerSpaceUser],
      mount,
    });

    const res = await ownerApp.fetch(get(`/api/v1/segment/${segmentA.id}/deleteImpact`));
    expect(res.status).toBe(200);
    expect((await parseSuccessBody<DeleteImpact>(res)).data).toEqual({
      removed: {},
      closed: {},
      degraded: { Segment: 1 },
      references: {},
    });

    expect((await viewerApp.fetch(get(`/api/v1/segment/${segmentA.id}/deleteImpact`))).status).toBe(
      403,
    );
  });

  it('Artifact route returns reparentedArtifactCount + ResourceBinding references, refuses root containers with 422, and denies viewers with 403', async () => {
    const { entity: ownerMember, context } = await createOrganizationUser({ role: Role.owner });
    const { entity: viewerMember, context: viewerContext } = await createOrganizationUser(
      { role: Role.viewer },
      { organization: context.organization },
    );

    const root = await fetchOwnerRootArtifactOrThrow({
      ownerModel: ArtifactOwnerModel.Organization,
      organizationId: context.organization.id,
      spaceId: null,
      userId: null,
    });
    const { entity: folder } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: context.organization },
    );
    const { entity: child } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: context.organization },
    );
    await createArtifactPlacement({
      readAccess: 'tenant',
      containerArtifactId: root.id,
      artifactId: folder.id,
    });
    await createArtifactPlacement({ containerArtifactId: folder.id, artifactId: child.id });
    await createResourceBinding({
      sourceModel: 'Artifact',
      sourceArtifactId: folder.id,
      resourceModel: 'Organization',
      resourceOrganizationId: context.organization.id,
      bindingType: 'banner',
    });

    const ownerApp = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [ownerMember],
      mount,
    });
    const viewerApp = createTestApp({
      mockUser: viewerContext.user,
      mockOrganizationUsers: [viewerMember],
      mount,
    });

    const res = await ownerApp.fetch(get(`/api/v1/artifact/${folder.id}/deleteImpact`));
    expect(res.status).toBe(200);
    expect(
      (await parseSuccessBody<DeleteImpact & { reparentedArtifactCount: number }>(res)).data,
    ).toEqual({
      removed: {},
      closed: {},
      degraded: {},
      references: { ResourceBinding: 1 },
      reparentedArtifactCount: 1,
    });

    expect((await ownerApp.fetch(get(`/api/v1/artifact/${root.id}/deleteImpact`))).status).toBe(
      422,
    );
    expect((await viewerApp.fetch(get(`/api/v1/artifact/${folder.id}/deleteImpact`))).status).toBe(
      403,
    );
  });
});
