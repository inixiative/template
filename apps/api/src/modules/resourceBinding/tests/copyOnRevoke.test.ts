import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Artifact,
  ArtifactPermission,
  Organization,
  OrganizationUser,
  ResourceBinding,
  User,
} from '@template/db/generated/client/client';
import {
  FileVersionStatus,
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
  Role,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createArtifactPermission,
  createCustomerRelationship,
  createFileVersion,
  createInquiry,
  createOrganization,
  createOrganizationUser,
  createSetting,
  createSpace,
  createUser,
} from '@template/db/test';
import { artifactRouter } from '#/modules/artifact';
import { artifactPermissionRouter } from '#/modules/artifactPermission';
import { artifactPlacementRouter } from '#/modules/artifactPlacement';
import { fileVersionRouter } from '#/modules/fileVersion';
import { inquiryRouter } from '#/modules/inquiry';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { resourceBindingRouter } from '#/modules/resourceBinding';
import { reconcileExpiredArtifactBindings } from '#/modules/resourceBinding/services/reconcileExpiredArtifactBindings';
import { withoutHookBindingReconcile } from '#/modules/resourceBinding/services/reconcileScope';
import { spaceRouter } from '#/modules/space';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

type TestFetch = ReturnType<typeof createTestApp>['fetch'];

describe('FEAT-030 Pass 2: Copy-on-Revoke reconciler & drift handling', () => {
  let artist: User;
  let clientAdmin: User;
  let clientOrg: Organization;
  let clientAdminMember: OrganizationUser;
  let artistFetch: TestFetch;
  let clientFetch: TestFetch;
  let anonFetch: TestFetch;

  const mountAll = [
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/me', meRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/organization', organizationRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/space', spaceRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/artifact', artifactRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/artifactPermission', artifactPermissionRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/artifactPlacement', artifactPlacementRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/fileVersion', fileVersionRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/resourceBinding', resourceBindingRouter),
    (
      app: Parameters<
        NonNullable<Parameters<typeof createTestApp>[0]>['mount'] extends (infer F)[] | undefined
          ? F
          : never
      >[0],
    ) => app.route('/api/v1/inquiry', inquiryRouter),
  ];

  const createFileWithVersion = async (
    fetchFn: TestFetch,
    ownerPath: string,
    name: string,
    options?: {
      readAccess?: 'private' | 'tenant' | 'public';
      contentType?: string;
      version?: number;
      confirmedAt?: Date;
      containerArtifactId?: string;
    },
  ) => {
    const res = await fetchFn(
      post(ownerPath, {
        kind: 'file',
        name,
        ...(options?.containerArtifactId
          ? { containerArtifactId: options.containerArtifactId }
          : {}),
        ...(options?.readAccess ? { readAccess: options.readAccess } : {}),
      }),
    );
    expect(res.status).toBe(201);
    const { data: artifact } = await parseSuccessBody<Artifact>(res);
    const { entity: version } = await createFileVersion({
      artifactId: artifact.id,
      version: options?.version ?? 1,
      status: FileVersionStatus.active,
      confirmedAt: options?.confirmedAt ?? new Date(),
      contentType: options?.contentType ?? 'image/png',
      key: `objects/test-${artifact.id}-v${options?.version ?? 1}`,
      size: 128,
      sha256: 'a'.repeat(64),
    });
    return { artifact, version };
  };

  beforeEach(async () => {
    artist = (await createUser()).entity;
    clientAdmin = (await createUser()).entity;
    clientOrg = (await createOrganization()).entity;
    clientAdminMember = (
      await createOrganizationUser(
        { role: Role.owner },
        { user: clientAdmin, organization: clientOrg },
      )
    ).entity;

    artistFetch = createTestApp({ mockUser: artist, mount: mountAll }).fetch;
    clientFetch = createTestApp({
      mockUser: clientAdmin,
      mockOrganizationUsers: [clientAdminMember],
      mount: mountAll,
    }).fetch;
    anonFetch = createTestApp({ mount: mountAll }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('Artist → Client Org logo cutoff: shifts binding in place to a private frozen v1 copy and never leaks v2', async () => {
    const { artifact: logoFile, version: v1 } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'brand-logo.png',
    );
    const { entity: grant } = await createArtifactPermission({
      artifactId: logoFile.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });

    const boundRes = await clientFetch(
      post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
        sourceModel: 'Artifact',
        sourceArtifactId: logoFile.id,
        bindingType: 'logo',
      }),
    );
    expect(boundRes.status).toBe(201);
    const { data: binding } = await parseSuccessBody<ResourceBinding>(boundRes);
    expect(binding.readAccess).toBe('public');

    // Artist revokes the grant, then publishes v2
    expect((await artistFetch(del(`/api/v1/artifactPermission/${grant.id}`))).status).toBe(204);
    await createFileVersion({
      artifactId: logoFile.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: new Date(),
      contentType: 'image/png',
      key: `objects/test-${logoFile.id}-v2`,
      size: 256,
      sha256: 'b'.repeat(64),
    });

    // Binding ID stays identical; sourceArtifactId shifted in place to a private copy owned by clientOrg
    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.deletedAt).toBeNull();
    expect(shifted.sourceArtifactId).not.toBe(logoFile.id);
    expect(shifted.readAccess).toBe('public');

    const copy = await db.artifact.findUniqueOrThrow({ where: { id: shifted.sourceArtifactId! } });
    expect(copy.ownerModel).toBe('Organization');
    expect(copy.organizationId).toBe(clientOrg.id);
    expect(copy.effectiveReadAccess).toBe('private');

    const copyVersions = await db.fileVersion.findMany({
      where: { artifactId: copy.id },
      orderBy: { version: 'asc' },
    });
    expect(copyVersions).toHaveLength(1);
    expect(copyVersions[0]!.key).toBe(v1.key);

    // Same public download URL keeps serving v1 anonymously, never v2
    const download = await parseSuccessBody<{ url: string }>(
      await anonFetch(get(`/api/v1/resourceBinding/${binding.id}/download`)),
    );
    expect(download.data.url).toContain(v1.key);
    expect(download.data.url).not.toContain('-v2');
  });

  it('deduplicates copies when an owner binds the same file as both logo and banner', async () => {
    const { artifact: shared } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'brand.png',
    );
    const { entity: grant } = await createArtifactPermission({
      artifactId: shared.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });

    const { data: logo } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: shared.id,
          bindingType: 'logo',
        }),
      ),
    );
    const { data: banner } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: shared.id,
          bindingType: 'banner',
        }),
      ),
    );

    expect((await artistFetch(del(`/api/v1/artifactPermission/${grant.id}`))).status).toBe(204);

    const [shiftedLogo, shiftedBanner] = await Promise.all([
      db.resourceBinding.findUniqueOrThrow({ where: { id: logo.id } }),
      db.resourceBinding.findUniqueOrThrow({ where: { id: banner.id } }),
    ]);
    expect(shiftedLogo.sourceArtifactId).not.toBe(shared.id);
    expect(shiftedLogo.sourceArtifactId).toBe(shiftedBanner.sourceArtifactId);

    const copies = await db.artifact.findMany({
      where: { ownerModel: 'Organization', organizationId: clientOrg.id, kind: 'file' },
    });
    expect(copies).toHaveLength(1);
  });

  it('resolves preserveOnRevoke via binding override and owner artifacts.preserveOnRevoke setting', async () => {
    const { artifact: shared } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'policy.png',
    );
    const { entity: grant } = await createArtifactPermission({
      artifactId: shared.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });

    // Owner setting defaults inherit -> none
    await createSetting({
      resourceModel: 'Organization',
      resourceOrganizationId: clientOrg.id,
      key: 'artifacts.preserveOnRevoke',
      valueText: 'none',
    });

    const { data: inheritBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: shared.id,
          bindingType: 'logo',
          preserveOnRevoke: 'inherit',
        }),
      ),
    );
    const { data: preserveBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: shared.id,
          bindingType: 'banner',
          preserveOnRevoke: 'preserve',
        }),
      ),
    );
    const { data: noneBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: shared.id,
          preserveOnRevoke: 'none',
        }),
      ),
    );

    expect((await artistFetch(del(`/api/v1/artifactPermission/${grant.id}`))).status).toBe(204);

    // inherit (following owner setting 'none') and explicit 'none' are soft-deleted; explicit 'preserve' copied
    expect(await db.resourceBinding.findUnique({ where: { id: inheritBinding.id } })).toBeNull();
    expect(await db.resourceBinding.findUnique({ where: { id: noneBinding.id } })).toBeNull();
    const preserved = await db.resourceBinding.findUniqueOrThrow({
      where: { id: preserveBinding.id },
    });
    expect(preserved.sourceArtifactId).not.toBe(shared.id);
  });

  it('reconciles on placement visibility narrowing (public → private) and folder removal', async () => {
    const { artifact: publicLogo } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'public-logo.png',
      { readAccess: 'public' },
    );
    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: publicLogo.id,
          bindingType: 'logo',
        }),
      ),
    );

    const placement = await db.artifactPlacement.findFirstOrThrow({
      where: { artifactId: publicLogo.id },
    });
    expect(
      (
        await artistFetch(
          patch(`/api/v1/artifactPlacement/${placement.id}`, { readAccess: 'private' }),
        )
      ).status,
    ).toBe(200);

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(publicLogo.id);
  });

  it('reconciles when CustomerRelationship is soft-deleted', async () => {
    const artistOrg = (await createOrganization()).entity;
    const artistOrgMember = (
      await createOrganizationUser({ role: Role.owner }, { user: artist, organization: artistOrg })
    ).entity;
    const artistOrgFetch = createTestApp({
      mockUser: artist,
      mockOrganizationUsers: [artistOrgMember],
      mount: mountAll,
    }).fetch;

    const { entity: relationship } = await createCustomerRelationship({
      customerModel: 'Organization',
      customerOrganizationId: clientOrg.id,
      providerModel: 'Organization',
      providerOrganizationId: artistOrg.id,
    });

    const { artifact: partnerLogo } = await createFileWithVersion(
      artistOrgFetch,
      `/api/v1/organization/${artistOrg.id}/artifacts`,
      'partner-logo.png',
    );
    await createArtifactPermission({
      artifactId: partnerLogo.id,
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationshipId: relationship.id,
      role: Role.viewer,
    });

    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: partnerLogo.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Ending the relationship cascades its ArtifactPermission → copy-on-revoke shifts the binding
    await db.customerRelationship.update({
      where: { id: relationship.id },
      data: { deletedAt: new Date() },
    });

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(partnerLogo.id);
  });

  it('reconciles when fromVersion is raised past active versions, and keeps live when a readable version remains', async () => {
    const { artifact: file } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'versioned.png',
      { version: 1 },
    );
    await createFileVersion({
      artifactId: file.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: new Date(),
      contentType: 'image/png',
      key: `objects/test-${file.id}-v2`,
      size: 128,
      sha256: 'b'.repeat(64),
    });
    const { entity: grant } = await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
      fromVersion: 1,
    });
    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Raising fromVersion to 2 still leaves v2 readable -> binding stays live
    expect(
      (await artistFetch(patch(`/api/v1/artifactPermission/${grant.id}`, { fromVersion: 2 })))
        .status,
    ).toBe(200);
    expect(
      (await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } })).sourceArtifactId,
    ).toBe(file.id);

    // Raising fromVersion to 5 leaves no readable active version -> freezes v2 (respecting prior floor 2!)
    expect(
      (await artistFetch(patch(`/api/v1/artifactPermission/${grant.id}`, { fromVersion: 5 })))
        .status,
    ).toBe(200);
    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(file.id);
    const copiedVersions = await db.fileVersion.findMany({
      where: { artifactId: shifted.sourceArtifactId! },
      orderBy: { version: 'asc' },
    });
    expect(copiedVersions.map((v) => v.version)).toEqual([2]);
  });

  it('same-owner delete stamps sourceDeletedAt and heals on restore; cross-owner delete preserves a copy', async () => {
    const { artifact: ownFile } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'own-logo.png',
    );
    const { data: ownBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: ownFile.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Same-owner delete stamps sourceDeletedAt (no clone into own root!)
    expect((await clientFetch(del(`/api/v1/artifact/${ownFile.id}`))).status).toBe(204);
    const stamped = await db.resourceBinding.findUniqueOrThrow({ where: { id: ownBinding.id } });
    expect(stamped.sourceArtifactId).toBe(ownFile.id);
    expect(stamped.sourceDeletedAt).toBeInstanceOf(Date);
    expect((await anonFetch(get(`/api/v1/resourceBinding/${ownBinding.id}/download`))).status).toBe(
      404,
    );

    // Restoring the file clears sourceDeletedAt and heals the logo
    await db.withDeleted(() =>
      db.artifact.update({ where: { id: ownFile.id }, data: { deletedAt: null } }),
    );
    const healed = await db.resourceBinding.findUniqueOrThrow({ where: { id: ownBinding.id } });
    expect(healed.sourceDeletedAt).toBeNull();
    expect((await anonFetch(get(`/api/v1/resourceBinding/${ownBinding.id}/download`))).status).toBe(
      200,
    );
  });

  it('reconciles expired grants using FileVersion.confirmedAt cutoff and never copies post-expiry versions', async () => {
    const t0 = new Date(Date.now() - 10_000);
    const expiresAt = new Date(Date.now() + 60_000);
    const tAfterExpiry = new Date(expiresAt.getTime() + 10_000);
    const cronNow = new Date(expiresAt.getTime() + 20_000);

    const { artifact: file, version: v1 } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'expiring.png',
      { version: 1, confirmedAt: t0 },
    );
    await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
      expiresAt,
    });

    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Simulate v2 being confirmed after expiresAt (before cron ran)
    await createFileVersion({
      artifactId: file.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: tAfterExpiry,
      contentType: 'image/png',
      key: `objects/test-${file.id}-v2`,
      size: 256,
      sha256: 'c'.repeat(64),
    });

    const firstRun = await reconcileExpiredArtifactBindings({ now: cronNow });
    expect(firstRun).toEqual({ preserved: 1, dropped: 0 });

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(file.id);
    const copiedVersions = await db.fileVersion.findMany({
      where: { artifactId: shifted.sourceArtifactId! },
    });
    expect(copiedVersions).toHaveLength(1);
    expect(copiedVersions[0]!.key).toBe(v1.key);

    // Re-running cron is idempotent
    expect(await reconcileExpiredArtifactBindings({ now: cronNow })).toEqual({
      preserved: 0,
      dropped: 0,
    });
  });

  it('recursively freezes readable folder subtree and skips unreadable items on revoke', async () => {
    const folderRes = await artistFetch(
      post('/api/v1/me/artifacts', { kind: 'folder', name: 'brand-kit' }),
    );
    expect(folderRes.status).toBe(201);
    const { data: folder } = await parseSuccessBody<Artifact>(folderRes);

    const { artifact: readableFile } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'logo.png',
      { containerArtifactId: folder.id },
    );
    const { artifact: privateChild } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'secret.png',
      { containerArtifactId: folder.id, readAccess: 'private' },
    );

    const { entity: folderGrant } = await createArtifactPermission({
      artifactId: folder.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });
    const { data: folderBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: folder.id,
        }),
      ),
    );

    expect((await artistFetch(del(`/api/v1/artifactPermission/${folderGrant.id}`))).status).toBe(
      204,
    );

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: folderBinding.id } });
    expect(shifted.sourceArtifactId).not.toBe(folder.id);

    const copiedChildren = await db.artifactPlacement.findMany({
      where: { containerArtifactId: shifted.sourceArtifactId! },
      include: { artifact: true },
    });
    expect(copiedChildren.map((p) => p.artifact.name)).toEqual([readableFile.name]);
    expect(copiedChildren.some((p) => p.artifact.name === privateChild.name)).toBe(false);
  });

  it('filters downloadResourceBinding by binding type contentTypePrefix on MIME drift and heals on next image', async () => {
    const { artifact: logoFile, version: v1 } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'drifting.png',
      { version: 1, contentType: 'image/png' },
    );
    const { data: logo } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: logoFile.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Upload a PDF as v2: logo download still serves v1 image/png
    await createFileVersion({
      artifactId: logoFile.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: new Date(),
      contentType: 'application/pdf',
      key: `objects/test-${logoFile.id}-v2-pdf`,
      size: 512,
      sha256: 'd'.repeat(64),
    });
    const duringDrift = await parseSuccessBody<{ url: string; contentType: string }>(
      await anonFetch(get(`/api/v1/resourceBinding/${logo.id}/download`)),
    );
    expect(duringDrift.data.url).toContain(v1.key);
    expect(duringDrift.data.contentType).toBe('image/png');

    // Upload an image/webp as v3: logo heals and serves v3
    const { entity: v3 } = await createFileVersion({
      artifactId: logoFile.id,
      version: 3,
      status: FileVersionStatus.active,
      confirmedAt: new Date(),
      contentType: 'image/webp',
      key: `objects/test-${logoFile.id}-v3-webp`,
      size: 256,
      sha256: 'e'.repeat(64),
    });
    const afterHeal = await parseSuccessBody<{ url: string; contentType: string }>(
      await anonFetch(get(`/api/v1/resourceBinding/${logo.id}/download`)),
    );
    expect(afterHeal.data.url).toContain(v3.key);
    expect(afterHeal.data.contentType).toBe('image/webp');
  });

  it('reconciles a User avatar bound to a tenant org file when the user leaves the organization', async () => {
    const member = (await createUser()).entity;
    const memberSeat = (
      await createOrganizationUser({ role: Role.member }, { user: member, organization: clientOrg })
    ).entity;
    const memberFetch = createTestApp({
      mockUser: member,
      mockOrganizationUsers: [memberSeat],
      mount: mountAll,
    }).fetch;

    const { artifact: tenantFile } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'team-avatar.png',
      { readAccess: 'tenant' },
    );

    const { data: avatar } = await parseSuccessBody<ResourceBinding>(
      await memberFetch(
        post('/api/v1/me/resourceBindings', {
          sourceModel: 'Artifact',
          sourceArtifactId: tenantFile.id,
          bindingType: 'avatar',
        }),
      ),
    );
    expect(avatar.sourceArtifactId).toBe(tenantFile.id);

    // Removing the user from clientOrg cuts tenant access -> shifts user avatar to a personal copy
    await db.organizationUser.update({
      where: { id: memberSeat.id },
      data: { deletedAt: new Date() },
    });

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: avatar.id } });
    expect(shifted.sourceArtifactId).not.toBe(tenantFile.id);
    const personalCopy = await db.artifact.findUniqueOrThrow({
      where: { id: shifted.sourceArtifactId! },
    });
    expect(personalCopy.ownerModel).toBe('User');
    expect(personalCopy.userId).toBe(member.id);
  });

  it('transferArtifact: sender with keepTracking keeps live binding while third party freezes copy', async () => {
    const targetOrg = (await createOrganization()).entity;
    const targetAdmin = (await createUser()).entity;
    const targetAdminMember = (
      await createOrganizationUser(
        { role: Role.owner },
        { user: targetAdmin, organization: targetOrg },
      )
    ).entity;
    const targetFetch = createTestApp({
      mockUser: targetAdmin,
      mockOrganizationUsers: [targetAdminMember],
      mount: mountAll,
    }).fetch;

    const thirdPartyOrg = (await createOrganization()).entity;
    const thirdPartyOwner = (await createUser()).entity;
    const thirdPartySeat = (
      await createOrganizationUser(
        { role: Role.owner },
        { user: thirdPartyOwner, organization: thirdPartyOrg },
      )
    ).entity;
    const thirdPartyFetch = createTestApp({
      mockUser: thirdPartyOwner,
      mockOrganizationUsers: [thirdPartySeat],
      mount: mountAll,
    }).fetch;

    const { artifact: file } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'transfer-logo.png',
    );
    await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: thirdPartyOrg.id,
      role: Role.viewer,
    });

    const { data: senderLogo } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );
    const { data: thirdPartyLogo } = await parseSuccessBody<ResourceBinding>(
      await thirdPartyFetch(
        post(`/api/v1/organization/${thirdPartyOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    const { entity: inquiry } = await createInquiry({
      type: InquiryType.transferArtifact,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: clientOrg.id,
      targetModel: InquiryResourceModel.Organization,
      targetOrganizationId: targetOrg.id,
      content: { artifactId: file.id, keepTracking: true },
    });
    const resolveRes = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: InquiryStatus.approved,
        allowTracking: true,
      }),
    );
    expect(resolveRes.status).toBe(200);

    // Sender kept tracking -> logo stays pointed at the transferred artifact
    expect(
      (await db.resourceBinding.findUniqueOrThrow({ where: { id: senderLogo.id } }))
        .sourceArtifactId,
    ).toBe(file.id);
    // Third party lost its wiped grant -> logo shifted to a frozen copy owned by thirdPartyOrg
    const shiftedThirdParty = await db.resourceBinding.findUniqueOrThrow({
      where: { id: thirdPartyLogo.id },
    });
    expect(shiftedThirdParty.sourceArtifactId).not.toBe(file.id);
  });

  it('refuses binding a file the owner cannot read when the caller only holds viewer (not manage)', async () => {
    const { artifact: artistPrivate } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'artist-secret.png',
    );
    // Share with clientAdmin personally as viewer (NOT with clientOrg)
    await createArtifactPermission({
      artifactId: artistPrivate.id,
      granteeModel: 'User',
      granteeUserId: clientAdmin.id,
      role: Role.viewer,
    });

    const attempt = await clientFetch(
      post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
        sourceModel: 'Artifact',
        sourceArtifactId: artistPrivate.id,
        bindingType: 'logo',
      }),
    );
    expect(attempt.status).toBe(403);

    // Once artist shares with clientOrg directly, clientAdmin can bind it
    const { entity: orgGrant } = await createArtifactPermission({
      artifactId: artistPrivate.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });
    expect(orgGrant.id).toBeTruthy();

    const allowed = await clientFetch(
      post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
        sourceModel: 'Artifact',
        sourceArtifactId: artistPrivate.id,
        bindingType: 'logo',
      }),
    );
    expect(allowed.status).toBe(201);
  });

  it('reconciles expired bindings inside revertFileVersion before activating a new version and keeps PATCH unable to change sourceArtifactId', async () => {
    const t0 = new Date(Date.now() - 120_000);
    const { artifact: file, version: v1 } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'revert-expiry.png',
      { version: 1, confirmedAt: t0 },
    );
    const { entity: v2 } = await createFileVersion({
      artifactId: file.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: new Date(Date.now() - 90_000),
      contentType: 'image/png',
      key: `objects/test-${file.id}-v2`,
      size: 256,
      sha256: 'f'.repeat(64),
    });

    // Bind while grant is live, then backdate expiresAt without firing the update hook so revertFileVersion
    // deterministically exercises pre-activation expiry reconciliation with zero wall-clock sleeps.
    const { entity: grant } = await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
      expiresAt: new Date(Date.now() + 60_000),
    });
    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    // PATCH strictly rejects unknown sourceArtifactId with 422 without mutating sourceArtifactId
    const otherFile = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'other.png',
    );
    const patchRes = await clientFetch(
      patch(`/api/v1/resourceBinding/${binding.id}`, {
        sourceArtifactId: otherFile.artifact.id,
        readAccess: 'public',
      }),
    );
    expect(patchRes.status).toBe(422);
    expect(
      (await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } })).sourceArtifactId,
    ).toBe(file.id);

    await withoutHookBindingReconcile([file.id], () =>
      db.artifactPermission.update({
        where: { id: grant.id },
        data: { expiresAt: new Date(Date.now() - 10_000) },
      }),
    );

    // Artist reverts to v1 -> creates v3, reconciling the expired binding BEFORE activating v3
    const revertRes = await artistFetch(
      post(`/api/v1/fileVersion/${v1.id}/revert`, { description: 'roll back' }),
    );
    expect(revertRes.status).toBe(200);

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(file.id);
    const copiedVersions = await db.fileVersion.findMany({
      where: { artifactId: shifted.sourceArtifactId! },
      orderBy: { version: 'asc' },
    });
    expect(copiedVersions.map((v) => v.key)).toEqual([v1.key, v2.key]);
  });

  it('soft-deleting an Organization with cross-owner and child-space bindings succeeds without 404 or detaching child bindings', async () => {
    const { entity: childSpace } = await createSpace({}, { organization: clientOrg });
    const { artifact: orgFile } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'org-asset.png',
      { readAccess: 'tenant' },
    );
    const { artifact: artistFile } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'external.png',
    );
    await createArtifactPermission({
      artifactId: artistFile.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
    });

    // External artist also binds orgFile so we verify third parties STILL preserve on org delete
    await createArtifactPermission({
      artifactId: orgFile.id,
      granteeModel: 'User',
      granteeUserId: artist.id,
      role: Role.viewer,
    });
    const { data: externalBinding } = await parseSuccessBody<ResourceBinding>(
      await artistFetch(
        post('/api/v1/me/resourceBindings', {
          sourceModel: 'Artifact',
          sourceArtifactId: orgFile.id,
          bindingType: 'avatar',
        }),
      ),
    );

    // Child space binds orgFile, and clientOrg binds artistFile
    const { data: spaceBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/space/${childSpace.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: orgFile.id,
          bindingType: 'logo',
        }),
      ),
    );
    const { data: orgBinding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: artistFile.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Tombstoning clientOrg must NOT throw 404 (root deleted before ResourceBinding) or detach child space bindings
    const deletedAt = new Date();
    await db.organization.update({ where: { id: clientOrg.id }, data: { deletedAt } });

    // Third-party artist binding preserved a copy in artist's root
    const shiftedExternal = await db.resourceBinding.findUniqueOrThrow({
      where: { id: externalBinding.id },
    });
    expect(shiftedExternal.sourceArtifactId).not.toBe(orgFile.id);

    // Child space binding & org binding stayed pointed at their original sources (tombstoned with org)
    const [deletedSpaceBinding, deletedOrgBinding] = await db.withDeleted(() =>
      Promise.all([
        db.resourceBinding.findUniqueOrThrow({ where: { id: spaceBinding.id } }),
        db.resourceBinding.findUniqueOrThrow({ where: { id: orgBinding.id } }),
      ]),
    );
    expect(deletedSpaceBinding.deletedAt).not.toBeNull();
    expect(deletedSpaceBinding.sourceArtifactId).toBe(orgFile.id);
    expect(deletedOrgBinding.deletedAt).not.toBeNull();
    expect(deletedOrgBinding.sourceArtifactId).toBe(artistFile.id);

    // Reviving the organization heals child space binding's sourceDeletedAt cleanly
    await db.withDeleted(() =>
      db.organization.update({ where: { id: clientOrg.id }, data: { deletedAt: null } }),
    );
    const revivedSpaceBinding = await db.resourceBinding.findUniqueOrThrow({
      where: { id: spaceBinding.id },
    });
    expect(revivedSpaceBinding.sourceDeletedAt).toBeNull();
  });

  it('auto-grants viewer to a Space owner without 422 and honors Space artifacts.preserveOnRevoke setting', async () => {
    const { entity: space } = await createSpace({}, { organization: clientOrg });
    const { artifact: personalFile } = await createFileWithVersion(
      clientFetch,
      '/api/v1/me/artifacts',
      'personal-space-logo.png',
    );

    // Client admin binds their personal private file onto a Space -> auto-grants viewer to Space (only granteeSpaceId!)
    const bindRes = await clientFetch(
      post(`/api/v1/space/${space.id}/resourceBindings`, {
        sourceModel: 'Artifact',
        sourceArtifactId: personalFile.id,
        bindingType: 'logo',
      }),
    );
    expect(bindRes.status).toBe(201);
    const { data: binding } = await parseSuccessBody<ResourceBinding>(bindRes);

    const autoGrant = await db.artifactPermission.findFirstOrThrow({
      where: {
        artifactId: personalFile.id,
        granteeModel: 'Space',
        granteeSpaceId: space.id,
      },
    });
    expect(autoGrant.granteeOrganizationId).toBeNull();

    // Configure Space setting artifacts.preserveOnRevoke = 'none' -> revoking grant drops binding instead of copying
    await createSetting({
      resourceModel: 'Space',
      resourceOrganizationId: clientOrg.id,
      resourceSpaceId: space.id,
      key: 'artifacts.preserveOnRevoke',
      valueText: 'none',
    });

    expect((await clientFetch(del(`/api/v1/artifactPermission/${autoGrant.id}`))).status).toBe(204);
    expect(await db.resourceBinding.findUnique({ where: { id: binding.id } })).toBeNull();
  });

  it('transferArtifact with keepTracking: false preserves sender binding instead of dropping it mid-transfer', async () => {
    const targetOrg = (await createOrganization()).entity;
    const targetAdmin = (await createUser()).entity;
    const targetAdminMember = (
      await createOrganizationUser(
        { role: Role.owner },
        { user: targetAdmin, organization: targetOrg },
      )
    ).entity;
    const targetFetch = createTestApp({
      mockUser: targetAdmin,
      mockOrganizationUsers: [targetAdminMember],
      mount: mountAll,
    }).fetch;

    const { artifact: file } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'no-track-logo.png',
    );
    const { data: senderLogo } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    const { entity: inquiry } = await createInquiry({
      type: InquiryType.transferArtifact,
      status: InquiryStatus.sent,
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: clientOrg.id,
      targetModel: InquiryResourceModel.Organization,
      targetOrganizationId: targetOrg.id,
      content: { artifactId: file.id, keepTracking: false },
    });
    const resolveRes = await targetFetch(
      post(`/api/v1/inquiry/${inquiry.id}/resolve`, {
        expectedUpdatedAt: new Date(inquiry.updatedAt).toISOString(),
        status: InquiryStatus.approved,
      }),
    );
    expect(resolveRes.status).toBe(200);

    const preserved = await db.resourceBinding.findUniqueOrThrow({ where: { id: senderLogo.id } });
    expect(preserved.deletedAt).toBeNull();
    expect(preserved.sourceArtifactId).not.toBe(file.id);
    const copy = await db.artifact.findUniqueOrThrow({
      where: { id: preserved.sourceArtifactId! },
    });
    expect(copy.ownerModel).toBe('Organization');
    expect(copy.organizationId).toBe(clientOrg.id);
  });

  it('enforces fromVersion on downloadResourceBinding and freezes copy when fromVersion passes last compatible MIME version', async () => {
    const { artifact: file, version: v1 } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'floor-drift.png',
      { version: 1, contentType: 'image/png' },
    );
    const { entity: grant } = await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
      fromVersion: 1,
    });

    const bindRes = await clientFetch(
      post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
        sourceModel: 'Artifact',
        sourceArtifactId: file.id,
        bindingType: 'logo',
      }),
    );
    expect(bindRes.status).toBe(201);
    const { data: logo } = await parseSuccessBody<ResourceBinding>(bindRes);

    // Upload v2 as PDF after binding -> download still serves v1 image/png
    await createFileVersion({
      artifactId: file.id,
      version: 2,
      status: FileVersionStatus.active,
      confirmedAt: new Date(),
      contentType: 'application/pdf',
      key: `objects/test-${file.id}-v2-pdf`,
      size: 256,
      sha256: 'd'.repeat(64),
    });

    // Raising fromVersion to 2 leaves only v2 (PDF) >= floor, so no image/* version is readable -> freezes v1 copy!
    expect(
      (await artistFetch(patch(`/api/v1/artifactPermission/${grant.id}`, { fromVersion: 2 })))
        .status,
    ).toBe(200);

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: logo.id } });
    expect(shifted.sourceArtifactId).not.toBe(file.id);
    const dl = await parseSuccessBody<{ url: string }>(
      await anonFetch(get(`/api/v1/resourceBinding/${logo.id}/download`)),
    );
    expect(dl.data.url).toContain(v1.key);
  });

  it('per-binding expiry cutoff: an earlier unrelated expired grant does not cut a later-expiring binding', async () => {
    const day2 = new Date(Date.now() - 10 * 86_400_000);
    const day10 = new Date(Date.now() - 2 * 86_400_000);
    const day11 = new Date(Date.now() - 1 * 86_400_000);
    const day12 = new Date();

    const otherOrg = (await createOrganization()).entity;
    const { artifact: file, version: v1 } = await createFileWithVersion(
      artistFetch,
      '/api/v1/me/artifacts',
      'multi-expiry.png',
      { version: 1, confirmedAt: day10 },
    );

    // Unrelated earlier expired grant on Day 2 (before v1 existed!)
    await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: otherOrg.id,
      role: Role.viewer,
      expiresAt: day2,
    });
    // clientOrg's grant expires on Day 11 (AFTER v1 existed on Day 10!)
    const { entity: clientGrant } = await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'Organization',
      granteeOrganizationId: clientOrg.id,
      role: Role.viewer,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const { data: binding } = await parseSuccessBody<ResourceBinding>(
      await clientFetch(
        post(`/api/v1/organization/${clientOrg.id}/resourceBindings`, {
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          bindingType: 'logo',
        }),
      ),
    );

    // Backdate clientGrant to Day 11 without triggering live mutation hook
    await withoutHookBindingReconcile([file.id], () =>
      db.artifactPermission.update({
        where: { id: clientGrant.id },
        data: { expiresAt: day11 },
      }),
    );

    const res = await reconcileExpiredArtifactBindings({ artifactIds: [file.id], now: day12 });
    expect(res).toEqual({ preserved: 1, dropped: 0 });

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: binding.id } });
    expect(shifted.sourceArtifactId).not.toBe(file.id);
    const copiedVersions = await db.fileVersion.findMany({
      where: { artifactId: shifted.sourceArtifactId! },
    });
    expect(copiedVersions.map((v) => v.key)).toEqual([v1.key]);
  });

  it('reconciles a User binding when an OrganizationUser role is demoted from admin to member on a private org file', async () => {
    const adminUser = (await createUser()).entity;
    const adminSeat = (
      await createOrganizationUser(
        { role: Role.admin },
        { user: adminUser, organization: clientOrg },
      )
    ).entity;
    const adminFetch = createTestApp({
      mockUser: adminUser,
      mockOrganizationUsers: [adminSeat],
      mount: mountAll,
    }).fetch;

    // Private org file: readable by org admin/owner, NOT readable by plain org member
    const { artifact: privateOrgFile } = await createFileWithVersion(
      clientFetch,
      `/api/v1/organization/${clientOrg.id}/artifacts`,
      'admin-only.png',
      { readAccess: 'private' },
    );

    const { data: avatar } = await parseSuccessBody<ResourceBinding>(
      await adminFetch(
        post('/api/v1/me/resourceBindings', {
          sourceModel: 'Artifact',
          sourceArtifactId: privateOrgFile.id,
          bindingType: 'avatar',
        }),
      ),
    );
    expect(avatar.sourceArtifactId).toBe(privateOrgFile.id);

    // Demote adminUser from admin -> member: loses read on private org file -> shifts avatar to personal copy!
    await db.organizationUser.update({
      where: { id: adminSeat.id },
      data: { role: Role.member },
    });

    const shifted = await db.resourceBinding.findUniqueOrThrow({ where: { id: avatar.id } });
    expect(shifted.sourceArtifactId).not.toBe(privateOrgFile.id);
    const personalCopy = await db.artifact.findUniqueOrThrow({
      where: { id: shifted.sourceArtifactId! },
    });
    expect(personalCopy.ownerModel).toBe('User');
    expect(personalCopy.userId).toBe(adminUser.id);
  });
});
