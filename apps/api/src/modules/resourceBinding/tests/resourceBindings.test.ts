import { beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Artifact,
  Organization,
  ResourceBinding,
  Space,
  User,
} from '@template/db/generated/client/client';
import { AuditSubjectModel, FileVersionStatus } from '@template/db/generated/client/enums';
import {
  createArtifactPermission,
  createFileVersion,
  createOrganizationUser,
  createResourceBinding,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { auditActorMiddleware } from '#/middleware/auth/auditActorMiddleware';
import { auditHistoryWhere } from '#/modules/admin/auditLog/queries/auditHistoryWhere';
import { artifactRouter } from '#/modules/artifact';
import { artifactPermissionRouter } from '#/modules/artifactPermission';
import { artifactPlacementRouter } from '#/modules/artifactPlacement';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { resourceBindingRouter } from '#/modules/resourceBinding';
import { spaceRouter } from '#/modules/space';
import { userRouter } from '#/modules/user';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

const mount: MountFn[] = [
  (app) => {
    app.use('*', auditActorMiddleware);
    app.route('/api/v1/artifact', artifactRouter);
    app.route('/api/v1/artifactPlacement', artifactPlacementRouter);
    app.route('/api/v1/artifactPermission', artifactPermissionRouter);
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/organizationUser', organizationUserRouter);
    app.route('/api/v1/resourceBinding', resourceBindingRouter);
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/user', userRouter);
  },
];

type Fetch = ReturnType<typeof createTestApp>['fetch'];

const createFile = async (
  fetchFn: Fetch,
  path: string,
  name: string,
  options?: { public?: boolean; contentType?: string | null },
): Promise<Artifact> => {
  const created = await parseSuccessBody<Artifact>(
    await fetchFn(post(path, { kind: 'file', name })),
  );
  const artifact = created.data;
  if (options?.public) {
    const placement = await db.artifactPlacement.findFirstOrThrow({
      where: { artifactId: artifact.id },
    });
    const patched = await fetchFn(
      patch(`/api/v1/artifactPlacement/${placement.id}`, { readAccess: 'public' }),
    );
    expect(patched.status).toBe(200);
  }
  if (options?.contentType !== null) {
    await createFileVersion({
      artifactId: artifact.id,
      status: FileVersionStatus.active,
      contentType: options?.contentType ?? 'image/png',
      key: `objects/test-${artifact.id}`,
      size: 128,
      sha256: 'a'.repeat(64),
    });
  }
  return artifact;
};

describe('ResourceBinding routes and invariants', () => {
  let owner: User;
  let admin: User;
  let member: User;
  let memberSeatId: string;
  let stranger: User;
  let organization: Organization;
  let space: Space;
  let ownerFetch: Fetch;
  let adminFetch: Fetch;
  let memberFetch: Fetch;
  let strangerFetch: Fetch;
  let anonFetch: Fetch;

  beforeEach(async () => {
    owner = (await createUser()).entity;
    admin = (await createUser()).entity;
    member = (await createUser()).entity;
    stranger = (await createUser()).entity;

    const organizationAdmin = await createOrganizationUser({ role: 'admin' }, { user: admin });
    organization = organizationAdmin.context.organization;
    const ownerSeat = (
      await createOrganizationUser({ role: 'owner' }, { organization, user: owner })
    ).entity;
    const memberSeat = (
      await createOrganizationUser({ role: 'member' }, { organization, user: member })
    ).entity;
    memberSeatId = memberSeat.id;

    space = (await createSpace({}, { organization })).entity;
    const adminSpaceSeat = (
      await createSpaceUser(
        { role: 'admin' },
        { organization, space, user: admin, organizationUser: organizationAdmin.entity },
      )
    ).entity;
    const memberSpaceSeat = (
      await createSpaceUser(
        { role: 'member' },
        { organization, space, user: member, organizationUser: memberSeat },
      )
    ).entity;

    ownerFetch = createTestApp({
      mount,
      mockUser: owner,
      mockOrganizationUsers: [ownerSeat],
    }).fetch;
    adminFetch = createTestApp({
      mount,
      mockUser: admin,
      mockOrganizationUsers: [organizationAdmin.entity],
      mockSpaceUsers: [adminSpaceSeat],
    }).fetch;
    memberFetch = createTestApp({
      mount,
      mockUser: member,
      mockOrganizationUsers: [memberSeat],
      mockSpaceUsers: [memberSpaceSeat],
    }).fetch;
    strangerFetch = createTestApp({ mount, mockUser: stranger }).fetch;
    anonFetch = createTestApp({ mount }).fetch;
  });

  describe('CRUD across User (/me), Organization, and Space', () => {
    it('supports URL and Artifact avatar bindings on /me, swap on PATCH, and soft-delete', async () => {
      const created = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          post('/api/v1/me/resourceBindings', {
            bindingType: 'avatar',
            sourceModel: 'url',
            url: 'https://cdn.example.com/avatar.png',
            media: { alt: 'My avatar' },
          }),
        ),
      );
      expect(created.data.resourceModel).toBe('User');
      expect(created.data.resourceUserId).toBe(owner.id);
      expect(created.data.bindingType).toBe('avatar');
      expect(created.data.sourceModel).toBe('url');
      expect(created.data.url).toBe('https://cdn.example.com/avatar.png');
      expect(created.data.order).toBe(1);

      const listed = await parseSuccessBody<ResourceBinding[]>(
        await ownerFetch(get('/api/v1/me/resourceBindings')),
      );
      expect(listed.data.map((row) => row.id)).toEqual([created.data.id]);

      const readAnon = await parseSuccessBody<ResourceBinding>(
        await anonFetch(get(`/api/v1/resourceBinding/${created.data.id}`)),
      );
      expect(readAnon.data.id).toBe(created.data.id);

      const anonUserList = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(get(`/api/v1/user/${owner.id}/resourceBindings`)),
      );
      expect(anonUserList.data.map((row) => row.id)).toEqual([created.data.id]);

      const strangerUserList = await parseSuccessBody<ResourceBinding[]>(
        await strangerFetch(get(`/api/v1/user/${owner.id}/resourceBindings`)),
      );
      expect(strangerUserList.data.map((row) => row.id)).toEqual([created.data.id]);

      const avatarFile = await createFile(ownerFetch, '/api/v1/me/artifacts', 'me.png', {
        public: true,
        contentType: 'image/png',
      });
      const swapped = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          patch(`/api/v1/resourceBinding/${created.data.id}`, {
            sourceModel: 'Artifact',
            sourceArtifactId: avatarFile.id,
            media: null,
          }),
        ),
      );
      expect(swapped.data.sourceModel).toBe('Artifact');
      expect(swapped.data.sourceArtifactId).toBe(avatarFile.id);
      expect(swapped.data.url).toBeNull();
      expect(swapped.data.media).toBeNull();

      const deleted = await ownerFetch(del(`/api/v1/resourceBinding/${created.data.id}`));
      expect(deleted.status).toBe(204);

      const afterDelete = await ownerFetch(get(`/api/v1/resourceBinding/${created.data.id}`));
      expect(afterDelete.status).toBe(404);
    });

    it('enforces org and space permissions on list, create, update, and delete', async () => {
      const organizationLogo = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'org-logo.png',
        { public: true },
      );

      expect(
        (
          await memberFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: organizationLogo.id,
            }),
          )
        ).status,
      ).toBe(403);

      const createdOrganizationBinding = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'Artifact',
            sourceArtifactId: organizationLogo.id,
          }),
        ),
      );
      expect(createdOrganizationBinding.data.resourceModel).toBe('Organization');
      expect(createdOrganizationBinding.data.resourceOrganizationId).toBe(organization.id);

      expect(
        (await memberFetch(get(`/api/v1/organization/${organization.id}/resourceBindings`))).status,
      ).toBe(200);
      const anonOrgList = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType]=logo`,
          ),
        ),
      );
      expect(anonOrgList.data.map((row) => row.id)).toEqual([createdOrganizationBinding.data.id]);
      const strangerOrgList = await parseSuccessBody<ResourceBinding[]>(
        await strangerFetch(get(`/api/v1/organization/${organization.id}/resourceBindings`)),
      );
      expect(strangerOrgList.data.map((row) => row.id)).toEqual([
        createdOrganizationBinding.data.id,
      ]);
      expect(
        (
          await memberFetch(
            patch(`/api/v1/resourceBinding/${createdOrganizationBinding.data.id}`, {
              sourceModel: 'url',
              url: 'https://cdn.example.com/x.png',
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (await memberFetch(del(`/api/v1/resourceBinding/${createdOrganizationBinding.data.id}`)))
          .status,
      ).toBe(403);

      const spaceBanner = await createFile(
        adminFetch,
        `/api/v1/space/${space.id}/artifacts`,
        'banner.webp',
        { public: true, contentType: 'image/webp' },
      );
      const createdSpace = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          post(`/api/v1/space/${space.id}/resourceBindings`, {
            bindingType: 'banner',
            sourceModel: 'Artifact',
            sourceArtifactId: spaceBanner.id,
          }),
        ),
      );
      expect(createdSpace.data.resourceModel).toBe('Space');
      expect(createdSpace.data.resourceSpaceId).toBe(space.id);

      const spaceList = await parseSuccessBody<ResourceBinding[]>(
        await memberFetch(get(`/api/v1/space/${space.id}/resourceBindings`)),
      );
      expect(spaceList.data.map((row) => row.id)).toEqual([createdSpace.data.id]);

      const anonSpaceList = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(get(`/api/v1/space/${space.id}/resourceBindings`)),
      );
      expect(anonSpaceList.data.map((row) => row.id)).toEqual([createdSpace.data.id]);
    });

    it('keeps non-public bindings (tracking) private to the resource and allows resource managers to delete them', async () => {
      const file = await createFile(ownerFetch, '/api/v1/me/artifacts', 'tracked.pdf', {
        public: true,
        contentType: 'application/pdf',
      });
      const tracking = (
        await createResourceBinding({
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          resourceModel: 'Organization',
          resourceOrganizationId: organization.id,
          bindingType: 'tracking',
        })
      ).entity;

      expect((await anonFetch(get(`/api/v1/resourceBinding/${tracking.id}`))).status).toBe(403);
      expect((await strangerFetch(get(`/api/v1/resourceBinding/${tracking.id}`))).status).toBe(403);
      expect((await memberFetch(get(`/api/v1/resourceBinding/${tracking.id}`))).status).toBe(200);

      // Owner list routes hide non-public bindings from anonymous/stranger callers even when filtered explicitly
      const anonFilteredTracking = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType]=tracking`,
          ),
        ),
      );
      expect(anonFilteredTracking.data).toEqual([]);
      const strangerFilteredTracking = await parseSuccessBody<ResourceBinding[]>(
        await strangerFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType]=tracking`,
          ),
        ),
      );
      expect(strangerFilteredTracking.data).toEqual([]);
      const memberOrgBindings = await parseSuccessBody<ResourceBinding[]>(
        await memberFetch(get(`/api/v1/organization/${organization.id}/resourceBindings`)),
      );
      expect(memberOrgBindings.data.map((row) => row.id)).toContain(tracking.id);

      // User list route hides non-public bindings from non-owners while the owner sees them
      const userTracking = (
        await createResourceBinding({
          sourceModel: 'Artifact',
          sourceArtifactId: file.id,
          resourceModel: 'User',
          resourceUserId: owner.id,
          bindingType: 'tracking',
        })
      ).entity;
      const anonUserBindings = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(get(`/api/v1/user/${owner.id}/resourceBindings`)),
      );
      expect(anonUserBindings.data).toEqual([]);
      const ownerUserBindings = await parseSuccessBody<ResourceBinding[]>(
        await ownerFetch(get(`/api/v1/user/${owner.id}/resourceBindings`)),
      );
      expect(ownerUserBindings.data.map((row) => row.id)).toContain(userTracking.id);

      // Artifact detail filters bindings through db:ResourceBinding.read
      const strangerDetail = await parseSuccessBody<{ resourceBindings: ResourceBinding[] }>(
        await strangerFetch(get(`/api/v1/artifact/${file.id}`)),
      );
      expect(strangerDetail.data.resourceBindings).toEqual([]);

      const memberDetail = await parseSuccessBody<{ resourceBindings: ResourceBinding[] }>(
        await memberFetch(get(`/api/v1/artifact/${file.id}`)),
      );
      expect(memberDetail.data.resourceBindings.map((row) => row.id)).toEqual([tracking.id]);

      // systemManaged: cannot create or patch directly, but manager can delete
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'tracking',
              sourceModel: 'Artifact',
              sourceArtifactId: file.id,
            }),
          )
        ).status,
      ).toBe(422);
      expect(
        (
          await adminFetch(
            patch(`/api/v1/resourceBinding/${tracking.id}`, {
              media: { note: 'tamper' },
            }),
          )
        ).status,
      ).toBe(422);
      expect((await adminFetch(del(`/api/v1/resourceBinding/${tracking.id}`))).status).toBe(204);
    });
  });

  describe('registry invariants and anchored cross-owner bind rule', () => {
    it('enforces bindingType registry, allowed resources, URL protocol, kind, MIME, requiresPublic, and immutable bindingType', async () => {
      // Unknown bindingType
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              bindingType: 'nonexistent',
              sourceModel: 'url',
              url: 'https://cdn.example.com/a.png',
            }),
          )
        ).status,
      ).toBe(422);

      // Wrong resource (logo is Organization/Space only, not User)
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              bindingType: 'logo',
              sourceModel: 'url',
              url: 'https://cdn.example.com/a.png',
            }),
          )
        ).status,
      ).toBe(422);

      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'javascript:alert(1)',
            }),
          )
        ).status,
      ).toBe(422);

      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'http://cdn.example.com/insecure.png',
            }),
          )
        ).status,
      ).toBe(422);

      // Folder rejected for logo (accepts file only)
      const folder = (
        await parseSuccessBody<Artifact>(
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/artifacts`, {
              kind: 'folder',
              name: 'Brand',
            }),
          ),
        )
      ).data;
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: folder.id,
            }),
          )
        ).status,
      ).toBe(422);

      // Private file rejected for requiresPublic binding
      const privateImage = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'private.png',
        { public: false, contentType: 'image/png' },
      );
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: privateImage.id,
            }),
          )
        ).status,
      ).toBe(422);

      // File with no active FileVersion rejected for MIME-constrained binding
      const emptyFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'empty.png',
        { public: true, contentType: null },
      );
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: emptyFile.id,
            }),
          )
        ).status,
      ).toBe(422);

      // Wrong MIME type (PDF for image/ logo)
      const pdfFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'spec.pdf',
        { public: true, contentType: 'application/pdf' },
      );
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: pdfFile.id,
            }),
          )
        ).status,
      ).toBe(422);

      // Immutable bindingType refused on PATCH (and filterLens works on list)
      const organizationLogoBinding = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/org-logo.png',
          }),
        ),
      );
      await adminFetch(
        post(`/api/v1/organization/${organization.id}/resourceBindings`, {
          bindingType: 'banner',
          sourceModel: 'url',
          url: 'https://cdn.example.com/org-banner.png',
        }),
      );
      // sanitizeKeys strips bindingType on HTTP PATCH; direct DB update refuses mutating bindingType
      await expect(
        db.resourceBinding.update({
          where: { id: organizationLogoBinding.data.id },
          data: { bindingType: 'banner' },
        }),
      ).rejects.toThrow();

      const filtered = await parseSuccessBody<ResourceBinding[]>(
        await adminFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType][equals]=logo`,
          ),
        ),
      );
      expect(filtered.data.map((row) => row.bindingType)).toEqual(['logo']);
    });

    it('requires a direct unexpired ArtifactPermission to bind a cross-owner artifact', async () => {
      const strangerPublicImage = await createFile(
        strangerFetch,
        '/api/v1/me/artifacts',
        'shared-logo.png',
        { public: true, contentType: 'image/png' },
      );

      // Public alone is NOT enough for cross-owner bind (no direct grant to org)
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: strangerPublicImage.id,
            }),
          )
        ).status,
      ).toBe(422);

      // Expired direct grant is NOT enough
      await createArtifactPermission({
        artifactId: strangerPublicImage.id,
        granteeModel: 'Organization',
        granteeOrganizationId: organization.id,
        role: 'viewer',
        expiresAt: new Date(Date.now() - 60_000),
      });
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: strangerPublicImage.id,
            }),
          )
        ).status,
      ).toBe(422);

      // Direct unexpired grant to Organization unlocks the bind
      await db.artifactPermission.updateManyAndReturn({
        where: { artifactId: strangerPublicImage.id, granteeOrganizationId: organization.id },
        data: { expiresAt: new Date(Date.now() + 3_600_000) },
      });
      const bound = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'Artifact',
            sourceArtifactId: strangerPublicImage.id,
          }),
        ),
      );
      expect(bound.data.sourceArtifactId).toBe(strangerPublicImage.id);

      const memberOwnedImage = await createFile(
        memberFetch,
        `/api/v1/organizationUser/${memberSeatId}/artifacts`,
        'member-logo.png',
        { public: true, contentType: 'image/png' },
      );
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: memberOwnedImage.id,
            }),
          )
        ).status,
      ).toBe(422);

      await createArtifactPermission({
        artifactId: memberOwnedImage.id,
        granteeModel: 'Organization',
        granteeOrganizationId: organization.id,
        role: 'viewer',
      });
      const memberBound = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'Artifact',
            sourceArtifactId: memberOwnedImage.id,
          }),
        ),
      );
      expect(memberBound.data.sourceArtifactId).toBe(memberOwnedImage.id);

      const strangerPrivateImage = await createFile(
        strangerFetch,
        '/api/v1/me/artifacts',
        'secret.png',
        { public: false, contentType: 'image/png' },
      );
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: strangerPrivateImage.id,
            }),
          )
        ).status,
      ).toBe(403);
    });
  });

  describe('single-cardinality replacement, concurrency, orderedList, audit, and cascade', () => {
    it('replaces single-cardinality bindings in place and serializes concurrent binds to one active row', async () => {
      const first = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/logo-1.png',
          }),
        ),
      );
      const second = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/logo-2.png',
          }),
        ),
      );
      expect(second.data.id).toBe(first.data.id);
      expect(second.data.url).toBe('https://cdn.example.com/logo-2.png');

      // Concurrent binds on a fresh Space produce exactly one active logo row
      const [resA, resB] = await Promise.all([
        adminFetch(
          post(`/api/v1/space/${space.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/space-a.png',
          }),
        ),
        adminFetch(
          post(`/api/v1/space/${space.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/space-b.png',
          }),
        ),
      ]);
      expect(resA.status).toBe(201);
      expect(resB.status).toBe(201);

      const activeSpaceLogos = await db.resourceBinding.findMany({
        where: { resourceModel: 'Space', resourceSpaceId: space.id, bindingType: 'logo' },
      });
      expect(activeSpaceLogos).toHaveLength(1);

      await expect(
        createResourceBinding({
          sourceModel: 'url',
          url: 'https://cdn.example.com/duplicate-logo.png',
          resourceModel: 'Space',
          resourceSpaceId: space.id,
          bindingType: 'logo',
        }),
      ).rejects.toThrow(/already has an active binding/);

      await expect(
        createResourceBinding({
          sourceModel: 'url',
          url: 'https://cdn.example.com/unknown.png',
          resourceModel: 'Space',
          resourceSpaceId: space.id,
          bindingType: 'unregisteredType',
        }),
      ).rejects.toThrow(/Unknown bindingType/);
    });

    it('maintains gapless order via orderedList, records AuditLog rows, and cascades on resource delete', async () => {
      const fileA = await createFile(ownerFetch, '/api/v1/me/artifacts', 'a.png', { public: true });
      const fileB = await createFile(ownerFetch, '/api/v1/me/artifacts', 'b.png', { public: true });
      const fileC = await createFile(ownerFetch, '/api/v1/me/artifacts', 'c.png', { public: true });

      const b1 = (
        await createResourceBinding({
          sourceModel: 'Artifact',
          sourceArtifactId: fileA.id,
          resourceModel: 'Space',
          resourceSpaceId: space.id,
          bindingType: 'tracking',
        })
      ).entity;
      const b2 = (
        await createResourceBinding({
          sourceModel: 'Artifact',
          sourceArtifactId: fileB.id,
          resourceModel: 'Space',
          resourceSpaceId: space.id,
          bindingType: 'tracking',
        })
      ).entity;
      const b3 = (
        await createResourceBinding({
          sourceModel: 'Artifact',
          sourceArtifactId: fileC.id,
          resourceModel: 'Space',
          resourceSpaceId: space.id,
          bindingType: 'tracking',
        })
      ).entity;
      expect([b1.order, b2.order, b3.order]).toEqual([1, 2, 3]);

      // Delete first item → remaining compact to 1, 2
      expect((await adminFetch(del(`/api/v1/resourceBinding/${b1.id}`))).status).toBe(204);
      const remaining = await db.resourceBinding.findMany({
        where: { resourceModel: 'Space', resourceSpaceId: space.id, bindingType: 'tracking' },
        orderBy: { order: 'asc' },
      });
      expect(remaining.map((row) => ({ id: row.id, order: row.order }))).toEqual([
        { id: b2.id, order: 1 },
        { id: b3.id, order: 2 },
      ]);

      // Audit logs captured for ResourceBinding lifecycle
      const createdLogo = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/space/${space.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/space-logo.png',
          }),
        ),
      );
      const audits = await db.auditLog.findMany({
        where: auditHistoryWhere({
          model: AuditSubjectModel.ResourceBinding,
          id: createdLogo.data.id,
        }),
      });
      expect(audits.length).toBeGreaterThanOrEqual(1);
      expect(audits[0]?.subjectResourceBindingId).toBe(createdLogo.data.id);
      expect(audits[0]?.contextSpaceId).toBe(space.id);
      expect(audits[0]?.contextOrganizationId).toBe(organization.id);

      // Soft-deleting the Space cascades deletedAt to its ResourceBindings, sparing sourceArtifact
      await db.space.update({ where: { id: space.id }, data: { deletedAt: new Date() } });
      expect(
        await db.resourceBinding.findMany({ where: { resourceSpaceId: space.id } }),
      ).toHaveLength(0);
      expect(await db.artifact.findUnique({ where: { id: fileB.id } })).not.toBeNull();
    });
  });
});
