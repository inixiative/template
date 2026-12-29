import { beforeEach, describe, expect, it } from 'bun:test';
import { db, revive } from '@template/db';
import type {
  Artifact,
  Organization,
  ResourceBinding,
  Space,
  User,
} from '@template/db/generated/client/client';
import {
  AuditSubjectModel,
  FileVersionStatus,
  PreserveOnRevoke,
} from '@template/db/generated/client/enums';
import {
  createArtifactPermission,
  createFileVersion,
  createOrganization,
  createOrganizationUser,
  createResourceBinding,
  createSpace,
  createSpaceUser,
  createToken,
  createUser,
} from '@template/db/test';
import { clearRulesCache, setRulesCache } from '#/hooks/rules/registry';
import { AUTH_PROBE_HEADER, AUTH_PROBE_SECRET } from '#/lib/utils/authProbe';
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
import { spaceUserRouter } from '#/modules/spaceUser';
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
    app.route('/api/v1/spaceUser', spaceUserRouter);
    app.route('/api/v1/user', userRouter);
  },
];

type Fetch = ReturnType<typeof createTestApp>['fetch'];

const createFile = async (
  fetchFn: Fetch,
  path: string,
  name: string,
  options?: { readAccess?: 'private' | 'tenant' | 'public'; contentType?: string | null },
): Promise<Artifact> => {
  const created = await parseSuccessBody<Artifact>(
    await fetchFn(post(path, { kind: 'file', name })),
  );
  const artifact = created.data;
  if (options?.readAccess && options.readAccess !== 'private') {
    const placement = await db.artifactPlacement.findFirstOrThrow({
      where: { artifactId: artifact.id },
    });
    const patched = await fetchFn(
      patch(`/api/v1/artifactPlacement/${placement.id}`, { readAccess: options.readAccess }),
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
  let memberSpaceSeatId: string;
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
    memberSpaceSeatId = memberSpaceSeat.id;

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

  describe('CRUD and 5-way ownership across User, Organization, Space, OrganizationUser, SpaceUser', () => {
    it('creates avatar bindings on /me, updates consumption/retention attributes on PATCH, and soft-deletes', async () => {
      const created = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          post('/api/v1/me/resourceBindings', {
            bindingType: 'avatar',
            sourceModel: 'url',
            url: 'https://cdn.example.com/avatar.png',
            mediaSettings: { alt: 'My avatar', crop: 'square' },
          }),
        ),
      );
      expect(created.data.ownerModel).toBe('User');
      expect(created.data.userId).toBe(owner.id);
      expect(created.data.targetModel).toBe('User');
      expect(created.data.targetUserId).toBe(owner.id);
      expect(created.data.bindingType).toBe('avatar');
      expect(created.data.sourceModel).toBe('url');
      expect(created.data.url).toBe('https://cdn.example.com/avatar.png');
      expect(created.data.preserveOnRevoke).toBe(PreserveOnRevoke.inherit);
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

      // PATCH mutates consumption/retention attributes only; connector fields stay unchanged
      const patched = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          patch(`/api/v1/resourceBinding/${created.data.id}`, {
            mediaSettings: { alt: 'Updated', playbackSpeed: 1.5 },
            conditions: { theme: 'dark' },
            preserveOnRevoke: PreserveOnRevoke.preserve,
          }),
        ),
      );
      expect(patched.data.id).toBe(created.data.id);
      expect(patched.data.url).toBe('https://cdn.example.com/avatar.png');
      expect(patched.data.mediaSettings).toEqual({ alt: 'Updated', playbackSpeed: 1.5 });
      expect(patched.data.conditions).toEqual({ theme: 'dark' });
      expect(patched.data.preserveOnRevoke).toBe(PreserveOnRevoke.preserve);

      const deleted = await ownerFetch(del(`/api/v1/resourceBinding/${created.data.id}`));
      expect(deleted.status).toBe(204);

      const afterDelete = await ownerFetch(get(`/api/v1/resourceBinding/${created.data.id}`));
      expect(afterDelete.status).toBe(404);
    });

    it('enforces organization, space, and member-seat permissions and keeps targetless bindings private', async () => {
      const organizationLogo = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'organization-logo.png',
        { readAccess: 'public' },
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

      const createdLogo = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'Artifact',
            sourceArtifactId: organizationLogo.id,
          }),
        ),
      );
      expect(createdLogo.data.ownerModel).toBe('Organization');
      expect(createdLogo.data.organizationId).toBe(organization.id);
      expect(createdLogo.data.targetModel).toBe('Organization');
      expect(createdLogo.data.targetOrganizationId).toBe(organization.id);

      // Targetless tracking binding on Organization
      const privatePdf = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'internal.pdf',
        { readAccess: 'private', contentType: 'application/pdf' },
      );
      const tracked = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: privatePdf.id,
            preserveOnRevoke: PreserveOnRevoke.none,
          }),
        ),
      );
      expect(tracked.data.targetModel).toBeNull();
      expect(tracked.data.bindingType).toBeNull();
      expect(tracked.data.preserveOnRevoke).toBe(PreserveOnRevoke.none);

      // Anonymous & stranger list routes see public logo with identifying source/target summaries, never targetless bindings
      const anonOrganizationList = await parseSuccessBody<
        (ResourceBinding & {
          sourceArtifact: { id: string; name: string; kind: string } | null;
          targetOrganization: { id: string; name: string } | null;
          targetUser: { id: string; name: string | null } | null;
        })[]
      >(
        await anonFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType]=logo`,
          ),
        ),
      );
      expect(anonOrganizationList.data.map((row) => row.id)).toEqual([createdLogo.data.id]);
      expect(anonOrganizationList.data[0]?.sourceArtifact).toEqual({
        id: organizationLogo.id,
        name: 'organization-logo.png',
        kind: 'file',
      });
      expect(anonOrganizationList.data[0]?.targetOrganization).toEqual({
        id: organization.id,
        name: organization.name,
      });

      const anonLogoRead = await parseSuccessBody<
        ResourceBinding & {
          sourceArtifact: { id: string; name: string; kind: string } | null;
          targetOrganization: { id: string; name: string } | null;
        }
      >(await anonFetch(get(`/api/v1/resourceBinding/${createdLogo.data.id}`)));
      expect(anonLogoRead.data.sourceArtifact?.name).toBe('organization-logo.png');
      expect(anonLogoRead.data.targetOrganization?.name).toBe(organization.name);

      // Related rows filter by id and name (labelledId); raw foreign keys are refused
      const listUrl = `/api/v1/organization/${organization.id}/resourceBindings`;
      for (const relatedRow of [
        `searchFields[sourceArtifact][id]=${organizationLogo.id}`,
        `searchFields[targetOrganization][id]=${organization.id}`,
        'searchFields[sourceArtifact][name][startsWith]=organization-logo',
      ]) {
        const related = await parseSuccessBody<ResourceBinding[]>(
          await anonFetch(get(`${listUrl}?${relatedRow}`)),
        );
        expect(related.data.map((row) => row.id)).toEqual([createdLogo.data.id]);
      }
      expect(
        (await anonFetch(get(`${listUrl}?searchFields[sourceArtifactId]=${organizationLogo.id}`)))
          .status,
      ).toBe(400);
      const otherSource = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(get(`${listUrl}?searchFields[sourceArtifact][id]=${tracked.data.id}`)),
      );
      expect(otherSource.data).toEqual([]);

      const strangerOrganizationList = await parseSuccessBody<ResourceBinding[]>(
        await strangerFetch(get(`/api/v1/organization/${organization.id}/resourceBindings`)),
      );
      expect(strangerOrganizationList.data.map((row) => row.id)).toEqual([createdLogo.data.id]);

      expect((await anonFetch(get(`/api/v1/resourceBinding/${tracked.data.id}`))).status).toBe(403);
      expect((await strangerFetch(get(`/api/v1/resourceBinding/${tracked.data.id}`))).status).toBe(
        403,
      );
      expect((await memberFetch(get(`/api/v1/resourceBinding/${tracked.data.id}`))).status).toBe(
        200,
      );

      // Organization member sees both logo and targetless binding, but cannot mutate
      const memberOrganizationList = await parseSuccessBody<ResourceBinding[]>(
        await memberFetch(get(`/api/v1/organization/${organization.id}/resourceBindings`)),
      );
      expect(memberOrganizationList.data.map((row) => row.id).sort()).toEqual(
        [createdLogo.data.id, tracked.data.id].sort(),
      );
      expect(
        (
          await memberFetch(
            patch(`/api/v1/resourceBinding/${createdLogo.data.id}`, {
              mediaSettings: { alt: 'nope' },
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (await memberFetch(del(`/api/v1/resourceBinding/${createdLogo.data.id}`))).status,
      ).toBe(403);

      // Artifact detail filters bindings through db:ResourceBinding.read
      const publicDoc = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'public-tracked.pdf',
        { readAccess: 'public', contentType: 'application/pdf' },
      );
      const publicTracked = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: publicDoc.id,
          }),
        ),
      );
      const strangerDetail = await parseSuccessBody<{ resourceBindings: ResourceBinding[] }>(
        await strangerFetch(get(`/api/v1/artifact/${publicDoc.id}`)),
      );
      expect(strangerDetail.data.resourceBindings).toEqual([]);
      const memberDetail = await parseSuccessBody<{ resourceBindings: ResourceBinding[] }>(
        await memberFetch(get(`/api/v1/artifact/${publicDoc.id}`)),
      );
      expect(memberDetail.data.resourceBindings.map((row) => row.id)).toEqual([
        publicTracked.data.id,
      ]);

      // Space banner + anonymous read
      const spaceBanner = await createFile(
        adminFetch,
        `/api/v1/space/${space.id}/artifacts`,
        'banner.webp',
        { readAccess: 'public', contentType: 'image/webp' },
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
      expect(createdSpace.data.ownerModel).toBe('Space');
      expect(createdSpace.data.organizationId).toBe(organization.id);
      expect(createdSpace.data.spaceId).toBe(space.id);
      expect(createdSpace.data.targetModel).toBe('Space');
      expect(createdSpace.data.targetOrganizationId).toBe(organization.id);
      expect(createdSpace.data.targetSpaceId).toBe(space.id);

      const anonSpaceList = await parseSuccessBody<ResourceBinding[]>(
        await anonFetch(get(`/api/v1/space/${space.id}/resourceBindings`)),
      );
      expect(anonSpaceList.data.map((row) => row.id)).toEqual([createdSpace.data.id]);

      // OrganizationUser & SpaceUser work-seat bindings
      const seatAvatar = await parseSuccessBody<ResourceBinding>(
        await memberFetch(
          post(`/api/v1/organizationUser/${memberSeatId}/resourceBindings`, {
            bindingType: 'avatar',
            sourceModel: 'url',
            url: 'https://cdn.example.com/work-avatar.png',
          }),
        ),
      );
      expect(seatAvatar.data.ownerModel).toBe('OrganizationUser');
      expect(seatAvatar.data.targetModel).toBe('OrganizationUser');
      expect(seatAvatar.data.targetOrganizationId).toBe(organization.id);
      expect(seatAvatar.data.targetUserId).toBe(member.id);

      const seatPrivateFile = await createFile(
        memberFetch,
        `/api/v1/spaceUser/${memberSpaceSeatId}/artifacts`,
        'seat-notes.pdf',
        { readAccess: 'private', contentType: 'application/pdf' },
      );
      const seatTracked = await parseSuccessBody<ResourceBinding>(
        await memberFetch(
          post(`/api/v1/spaceUser/${memberSpaceSeatId}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: seatPrivateFile.id,
          }),
        ),
      );
      expect(seatTracked.data.ownerModel).toBe('SpaceUser');
      expect(seatTracked.data.targetModel).toBeNull();

      // Organization admin cannot see member's private seat targetless binding; organization owner has break-glass read
      const adminSeatList = await parseSuccessBody<ResourceBinding[]>(
        await adminFetch(get(`/api/v1/spaceUser/${memberSpaceSeatId}/resourceBindings`)),
      );
      expect(adminSeatList.data).toEqual([]);
      const ownerSeatList = await parseSuccessBody<ResourceBinding[]>(
        await ownerFetch(get(`/api/v1/spaceUser/${memberSpaceSeatId}/resourceBindings`)),
      );
      expect(ownerSeatList.data.map((row) => row.id)).toEqual([seatTracked.data.id]);
    });
  });

  describe('registry invariants, owner-target match, and immutability', () => {
    it('enforces the binding type registry, owner-target match, URL protocol, what the artifact must be, and immutable connectors', async () => {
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

      // bindingType with explicit targetModel: null
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              targetModel: null,
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'https://cdn.example.com/a.png',
            }),
          )
        ).status,
      ).toBe(422);

      // targetModel without bindingType
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              targetModel: 'User',
              targetUserId: owner.id,
              sourceModel: 'url',
              url: 'https://cdn.example.com/a.png',
            }),
          )
        ).status,
      ).toBe(422);

      // Wrong target for bindingType (logo is Organization/Space only, not User)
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

      // The caller needs permission on the target: another tenant and a member's own slot are refused
      const otherOrganization = (await createOrganization()).entity;
      const otherSpace = (await createSpace({}, { organization: otherOrganization })).entity;
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              targetModel: 'Space',
              targetOrganizationId: otherOrganization.id,
              targetSpaceId: otherSpace.id,
              bindingType: 'logo',
              sourceModel: 'url',
              url: 'https://cdn.example.com/other.png',
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              targetModel: 'OrganizationUser',
              targetOrganizationId: organization.id,
              targetUserId: member.id,
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'https://cdn.example.com/squat.png',
            }),
          )
        ).status,
      ).toBe(403);
      // A target that does not exist is refused the same way
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              targetModel: 'OrganizationUser',
              targetUserId: stranger.id,
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'https://cdn.example.com/missing-member.png',
            }),
          )
        ).status,
      ).toBe(403);

      const strangerAvatar = await parseSuccessBody<ResourceBinding>(
        await strangerFetch(
          post('/api/v1/me/resourceBindings', {
            bindingType: 'avatar',
            sourceModel: 'url',
            url: 'https://cdn.example.com/stranger-avatar.png',
          }),
        ),
      );
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              targetModel: 'User',
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'https://cdn.example.com/incomplete-target.png',
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        await db.resourceBinding.findFirst({ where: { id: strangerAvatar.data.id } }),
      ).not.toBeNull();

      const otherOrganizationLogo = (
        await createResourceBinding({
          ownerModel: 'Organization',
          organizationId: otherOrganization.id,
          targetModel: 'Organization',
          targetOrganizationId: otherOrganization.id,
          bindingType: 'logo',
          isUnique: true,
          sourceModel: 'url',
          url: 'https://cdn.example.com/other-organization-logo.png',
        })
      ).entity;
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              targetModel: 'Organization',
              targetOrganizationId: otherOrganization.id,
              bindingType: 'logo',
              sourceModel: 'url',
              url: 'https://cdn.example.com/cross-organization-target.png',
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await adminFetch(
            post(
              `/api/v1/organization/${organization.id}/resourceBindings`,
              {
                targetModel: 'Organization',
                targetOrganizationId: otherOrganization.id,
                bindingType: 'logo',
                sourceModel: 'url',
                url: 'https://cdn.example.com/cross-organization-probe.png',
              },
              { [AUTH_PROBE_HEADER]: AUTH_PROBE_SECRET },
            ),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              targetOrganizationId: otherOrganization.id,
              bindingType: 'logo',
              sourceModel: 'url',
              url: 'https://cdn.example.com/stray-target-id.png',
            }),
          )
        ).status,
      ).toBe(422);
      expect(
        await db.resourceBinding.findFirst({ where: { id: otherOrganizationLogo.id } }),
      ).not.toBeNull();

      // Non-HTTPS and private/internal URLs rejected by PUBLIC_URL_MODELS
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
      expect(
        (
          await ownerFetch(
            post('/api/v1/me/resourceBindings', {
              bindingType: 'avatar',
              sourceModel: 'url',
              url: 'https://10.0.0.1/private-avatar.png',
            }),
          )
        ).status,
      ).toBe(422);

      // Folder rejected for logo (accepts file only), but accepted for targetless tracking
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
      const trackedFolder = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: folder.id,
          }),
        ),
      );
      expect(trackedFolder.data.targetModel).toBeNull();

      // Targetless tracking bindings must stay private (on create and on PATCH)
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              sourceModel: 'Artifact',
              sourceArtifactId: folder.id,
              readAccess: 'public',
            }),
          )
        ).status,
      ).toBe(422);
      expect(
        (
          await adminFetch(
            patch(`/api/v1/resourceBinding/${trackedFolder.data.id}`, {
              readAccess: 'public',
            }),
          )
        ).status,
      ).toBe(422);

      // A file with no active version has no contentType to match
      const emptyFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'empty.png',
        { readAccess: 'public', contentType: null },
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

      // A PDF is refused for a logo
      const pdfFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'spec.pdf',
        { readAccess: 'public', contentType: 'application/pdf' },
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

      // Direct DB update refuses mutating connector fields (source, target, bindingType)
      const organizationLogo = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/organization-logo.png',
          }),
        ),
      );
      await expect(
        db.resourceBinding.update({
          where: { id: organizationLogo.data.id },
          data: { bindingType: 'banner' },
        }),
      ).rejects.toThrow();
      await expect(
        db.resourceBinding.update({
          where: { id: organizationLogo.data.id },
          data: { url: 'https://cdn.example.com/other.png' },
        }),
      ).rejects.toThrow();
      await expect(
        db.resourceBinding.update({
          where: { id: organizationLogo.data.id },
          data: { sourceModel: 'Artifact', sourceArtifactId: pdfFile.id, url: null },
        }),
      ).rejects.toThrow();

      // filterLens works on list
      const filtered = await parseSuccessBody<ResourceBinding[]>(
        await adminFetch(
          get(
            `/api/v1/organization/${organization.id}/resourceBindings?searchFields[bindingType][equals]=logo&searchFields[targetModel][equals]=Organization`,
          ),
        ),
      );
      expect(filtered.data.map((row) => row.id)).toEqual([organizationLogo.data.id]);
    });
  });

  describe('the caller must be able to read the source', () => {
    it('binds what the caller can read, publicly, through a folder or privately, and refuses the rest', async () => {
      // 1. Public artifact owned by stranger can be bound as Organization logo (no direct grant needed)
      const strangerPublicImage = await createFile(
        strangerFetch,
        '/api/v1/me/artifacts',
        'public-logo.png',
        { readAccess: 'public', contentType: 'image/png' },
      );
      const boundPublic = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'Artifact',
            sourceArtifactId: strangerPublicImage.id,
          }),
        ),
      );
      expect(boundPublic.data.sourceArtifactId).toBe(strangerPublicImage.id);

      // 2. Private file inside a folder shared with Organization (inherited grant) can be bound by Organization
      const sharedFolder = (
        await parseSuccessBody<Artifact>(
          await strangerFetch(post('/api/v1/me/artifacts', { kind: 'folder', name: 'Brand Kit' })),
        )
      ).data;
      const folderFile = await parseSuccessBody<Artifact>(
        await strangerFetch(
          post('/api/v1/me/artifacts', {
            kind: 'file',
            name: 'guidelines.pdf',
            containerArtifactId: sharedFolder.id,
          }),
        ),
      );
      await createArtifactPermission({
        artifactId: sharedFolder.id,
        granteeModel: 'Organization',
        granteeOrganizationId: organization.id,
        role: 'viewer',
      });
      const boundInherited = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: folderFile.data.id,
          }),
        ),
      );
      expect(boundInherited.data.sourceArtifactId).toBe(folderFile.data.id);

      // 3. A private file: whoever can read it may bind it, and nobody else
      const adminPrivate = await createFile(adminFetch, '/api/v1/me/artifacts', 'admin.pdf', {
        readAccess: 'private',
        contentType: 'application/pdf',
      });
      const organizationPath = `/api/v1/organization/${organization.id}/resourceBindings`;
      const adminPrivateBinding = {
        sourceModel: 'Artifact',
        sourceArtifactId: adminPrivate.id,
      };
      expect((await ownerFetch(post(organizationPath, adminPrivateBinding))).status).toBe(403);
      const bound = await parseSuccessBody<ResourceBinding>(
        await adminFetch(post(organizationPath, adminPrivateBinding)),
      );

      // Binding admin's personal file onto the organization auto-grants viewer to the organization
      // so the tenant has explicit backing for copy-on-revoke; outsiders remain 403.
      const boundPath = `/api/v1/resourceBinding/${bound.data.id}`;
      expect((await memberFetch(get(boundPath))).status).toBe(200);
      expect((await memberFetch(get(`/api/v1/artifact/${adminPrivate.id}`))).status).toBe(200);
      const memberBindingDownload = await parseSuccessBody<{ url: string; contentType: string }>(
        await memberFetch(get(`${boundPath}/download`)),
      );
      expect(memberBindingDownload.data.url).toContain('objects/test-');
      expect(memberBindingDownload.data.contentType).toBe('application/pdf');
      expect((await anonFetch(get(`${boundPath}/download`))).status).toBe(403);
      expect((await strangerFetch(get(`/api/v1/artifact/${adminPrivate.id}`))).status).toBe(403);

      // 4. A url binding cannot name an artifact, so it says nothing about one the caller cannot read
      expect(
        (
          await ownerFetch(
            post(organizationPath, {
              ...adminPrivateBinding,
              sourceModel: 'url',
              url: 'https://cdn.example.com/a.png',
            }),
          )
        ).status,
      ).toBe(422);

      // 5. A member binds their own private file onto their seat
      const memberPrivateFile = await createFile(
        memberFetch,
        `/api/v1/organizationUser/${memberSeatId}/artifacts`,
        'member-private.pdf',
        { readAccess: 'private', contentType: 'application/pdf' },
      );
      const seatBinding = { sourceModel: 'Artifact', sourceArtifactId: memberPrivateFile.id };
      const seatPath = `/api/v1/organizationUser/${memberSeatId}/resourceBindings`;
      expect((await memberFetch(post(seatPath, seatBinding))).status).toBe(201);
      expect((await adminFetch(post(organizationPath, seatBinding))).status).toBe(403);
    });

    it('lets a client bind an artist private file as a public or private logo and download through the binding', async () => {
      // Artist keeps logo.png private and shares viewer access with the client organization
      const artistPrivateLogo = await createFile(
        strangerFetch,
        '/api/v1/me/artifacts',
        'logo.png',
        {
          readAccess: 'private',
          contentType: 'image/png',
        },
      );
      await createArtifactPermission({
        artifactId: artistPrivateLogo.id,
        granteeModel: 'Organization',
        granteeOrganizationId: organization.id,
        role: 'viewer',
      });

      // Client binds it as a private logo first: org members read & download, anon gets 403
      const privateLogo = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            readAccess: 'private',
            sourceModel: 'Artifact',
            sourceArtifactId: artistPrivateLogo.id,
          }),
        ),
      );
      expect(privateLogo.data.readAccess).toBe('private');
      const logoPath = `/api/v1/resourceBinding/${privateLogo.data.id}`;
      expect((await anonFetch(get(logoPath))).status).toBe(403);
      expect((await anonFetch(get(`${logoPath}/download`))).status).toBe(403);
      expect((await memberFetch(get(`${logoPath}/download`))).status).toBe(200);

      // Flipping the binding to public lets anon download the logo without ever granting db:Artifact.read
      const flipped = await parseSuccessBody<ResourceBinding>(
        await adminFetch(patch(logoPath, { readAccess: 'public' })),
      );
      expect(flipped.data.readAccess).toBe('public');
      const anonDownload = await parseSuccessBody<{ url: string; contentType: string }>(
        await anonFetch(get(`${logoPath}/download`)),
      );
      expect(anonDownload.data.url).toContain('objects/test-');
      expect(anonDownload.data.contentType).toBe('image/png');
      expect((await anonFetch(get(`/api/v1/artifact/${artistPrivateLogo.id}`))).status).toBe(403);
      expect(
        (await anonFetch(get(`/api/v1/artifact/${artistPrivateLogo.id}/download`))).status,
      ).toBe(403);

      // Org-locked private banner on a Space: Space member reads & downloads, non-space Org admin gets 403
      const orgAdminOnly = (await createUser()).entity;
      const orgAdminOnlySeat = (
        await createOrganizationUser({ role: 'admin' }, { organization, user: orgAdminOnly })
      ).entity;
      const orgAdminOnlyFetch = createTestApp({
        mount,
        mockUser: orgAdminOnly,
        mockOrganizationUsers: [orgAdminOnlySeat],
      }).fetch;

      const privateSpaceBanner = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            targetModel: 'Space',
            targetOrganizationId: organization.id,
            targetSpaceId: space.id,
            bindingType: 'banner',
            readAccess: 'private',
            sourceModel: 'Artifact',
            sourceArtifactId: artistPrivateLogo.id,
          }),
        ),
      );
      const bannerPath = `/api/v1/resourceBinding/${privateSpaceBanner.data.id}`;
      expect((await memberFetch(get(`${bannerPath}/download`))).status).toBe(200);
      expect((await orgAdminOnlyFetch(get(bannerPath))).status).toBe(403);
      expect((await orgAdminOnlyFetch(get(`${bannerPath}/download`))).status).toBe(403);
      expect((await anonFetch(get(bannerPath))).status).toBe(403);

      // Private work avatar on OrganizationUser: coworker in same org reads, stranger/anon get 403
      const privateWorkAvatar = await parseSuccessBody<ResourceBinding>(
        await memberFetch(
          post(`/api/v1/organizationUser/${memberSeatId}/resourceBindings`, {
            bindingType: 'avatar',
            readAccess: 'private',
            sourceModel: 'url',
            url: 'https://cdn.example.com/private-work-avatar.png',
          }),
        ),
      );
      const avatarPath = `/api/v1/resourceBinding/${privateWorkAvatar.data.id}`;
      expect((await orgAdminOnlyFetch(get(avatarPath))).status).toBe(200);
      expect((await strangerFetch(get(avatarPath))).status).toBe(403);
      expect((await anonFetch(get(avatarPath))).status).toBe(403);
      // URL binding and folder binding cannot be downloaded via /download
      expect((await memberFetch(get(`${avatarPath}/download`))).status).toBe(422);

      const folder = (
        await parseSuccessBody<Artifact>(
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/artifacts`, {
              kind: 'folder',
              name: 'Assets',
            }),
          ),
        )
      ).data;
      const folderBinding = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: folder.id,
          }),
        ),
      );
      expect(
        (await adminFetch(get(`/api/v1/resourceBinding/${folderBinding.data.id}/download`))).status,
      ).toBe(422);

      // Pending-only and soft-deleted source artifacts return 404 on /download
      const pendingOnlyFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'pending.png',
        { readAccess: 'private', contentType: null },
      );
      await createFileVersion({
        artifactId: pendingOnlyFile.id,
        status: FileVersionStatus.pending,
        contentType: 'image/png',
        key: `objects/pending-${pendingOnlyFile.id}`,
        size: 64,
        sha256: 'b'.repeat(64),
      });
      const pendingBinding = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: pendingOnlyFile.id,
          }),
        ),
      );
      expect(
        (await adminFetch(get(`/api/v1/resourceBinding/${pendingBinding.data.id}/download`)))
          .status,
      ).toBe(404);

      // Cross-owner delete preserves a frozen copy in place so the public logo keeps serving (200);
      // same-owner delete stamps sourceDeletedAt and returns 404 on /download until restored.
      await db.artifact.update({
        where: { id: artistPrivateLogo.id },
        data: { deletedAt: new Date() },
      });
      expect((await anonFetch(get(`${logoPath}/download`))).status).toBe(200);

      const ownFile = await createFile(
        adminFetch,
        `/api/v1/organization/${organization.id}/artifacts`,
        'own-logo.png',
        { readAccess: 'private', contentType: 'image/png' },
      );
      const ownBinding = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            sourceModel: 'Artifact',
            sourceArtifactId: ownFile.id,
          }),
        ),
      );
      await db.artifact.update({
        where: { id: ownFile.id },
        data: { deletedAt: new Date() },
      });
      expect(
        (await adminFetch(get(`/api/v1/resourceBinding/${ownBinding.data.id}/download`))).status,
      ).toBe(404);

      // fromVersion gate: a grantee with fromVersion: 2 cannot bind a v1-only file to leak v1
      const versionGatedFile = await createFile(
        strangerFetch,
        '/api/v1/me/artifacts',
        'versioned.png',
        { readAccess: 'private', contentType: null },
      );
      await createFileVersion({
        artifactId: versionGatedFile.id,
        version: 1,
        status: FileVersionStatus.active,
        contentType: 'image/png',
        key: `objects/test-v1-${versionGatedFile.id}`,
        size: 128,
        sha256: 'a'.repeat(64),
      });
      await createArtifactPermission({
        artifactId: versionGatedFile.id,
        granteeModel: 'Organization',
        granteeOrganizationId: organization.id,
        role: 'viewer',
        fromVersion: 2,
      });
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'banner',
              sourceModel: 'Artifact',
              sourceArtifactId: versionGatedFile.id,
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              sourceModel: 'Artifact',
              sourceArtifactId: versionGatedFile.id,
            }),
          )
        ).status,
      ).toBe(403);

      // Once v2 is active, binding succeeds and /download serves v2
      await createFileVersion({
        artifactId: versionGatedFile.id,
        version: 2,
        status: FileVersionStatus.active,
        contentType: 'image/png',
        key: `objects/test-v2-${versionGatedFile.id}`,
        size: 256,
        sha256: 'c'.repeat(64),
      });
      const versionedBanner = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'banner',
            sourceModel: 'Artifact',
            sourceArtifactId: versionGatedFile.id,
          }),
        ),
      );
      const v2Download = await parseSuccessBody<{ version: number; url: string }>(
        await anonFetch(get(`/api/v1/resourceBinding/${versionedBanner.data.id}/download`)),
      );
      expect(v2Download.data.version).toBe(2);
      expect(v2Download.data.url).toContain('objects/test-v2-');
    });
  });

  describe('unique soft-delete+create, concurrency, orderedList, audit, and cascade', () => {
    it('refuses a second unique binding until the first is deleted, and lets one of two concurrent binds through', async () => {
      const first = await parseSuccessBody<ResourceBinding>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/logo-1.png',
            mediaSettings: { crop: '16:9' },
            conditions: { region: 'us' },
          }),
        ),
      );
      const secondLogo = () =>
        adminFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, {
            bindingType: 'logo',
            sourceModel: 'url',
            url: 'https://cdn.example.com/logo-2.png',
          }),
        );
      expect((await secondLogo()).status).toBe(409);
      expect((await adminFetch(del(`/api/v1/resourceBinding/${first.data.id}`))).status).toBe(204);
      const second = await parseSuccessBody<ResourceBinding>(await secondLogo());

      // Fresh edge: new id, no stale mediaSettings/conditions, old row tombstoned
      expect(second.data.id).not.toBe(first.data.id);
      expect(second.data.url).toBe('https://cdn.example.com/logo-2.png');
      expect(second.data.mediaSettings).toBeNull();
      expect(second.data.conditions).toBeNull();

      const oldRow = await db.withDeleted(() =>
        db.resourceBinding.findUnique({ where: { id: first.data.id } }),
      );
      expect(oldRow?.deletedAt).not.toBeNull();

      // Reviving the old tombstoned logo while the slot is occupied is refused by the unique index
      await expect(
        db.withDeleted(() =>
          db.resourceBinding.update({ where: { id: first.data.id }, data: { deletedAt: null } }),
        ),
      ).rejects.toMatchObject({ code: 'P2002' });

      // Tombstoning the current logo frees the slot so reviving it succeeds despite the older tombstone
      expect((await adminFetch(del(`/api/v1/resourceBinding/${second.data.id}`))).status).toBe(204);
      const [revivedLogo] = await revive(db.resourceBinding, { id: second.data.id });
      expect(revivedLogo?.id).toBe(second.data.id);
      expect(revivedLogo?.deletedAt).toBeNull();

      // Soft-deleting and reviving the Organization after an earlier logo was deleted revives cleanly with one active logo
      await db.organization.update({
        where: { id: organization.id },
        data: { deletedAt: new Date() },
      });
      const [revivedOrganization] = await revive(db.organization, { id: organization.id });
      expect(revivedOrganization?.id).toBe(organization.id);
      expect(revivedOrganization?.deletedAt).toBeNull();
      const revivedOrganizationLogos = await db.resourceBinding.findMany({
        where: {
          targetModel: 'Organization',
          targetOrganizationId: organization.id,
          bindingType: 'logo',
        },
      });
      expect(revivedOrganizationLogos.map((row) => row.id)).toEqual([second.data.id]);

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
      expect([resA.status, resB.status].sort()).toEqual([201, 409]);

      const notDeletedSpaceLogos = await db.resourceBinding.findMany({
        where: { targetModel: 'Space', targetSpaceId: space.id, bindingType: 'logo' },
      });
      expect(notDeletedSpaceLogos).toHaveLength(1);

      // A direct write meets the unique index and the row rules
      await expect(
        createResourceBinding({
          ownerModel: 'Space',
          organizationId: organization.id,
          spaceId: space.id,
          sourceModel: 'url',
          url: 'https://cdn.example.com/duplicate-logo.png',
          targetModel: 'Space',
          targetOrganizationId: organization.id,
          targetSpaceId: space.id,
          bindingType: 'logo',
          isUnique: true,
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      await expect(
        createResourceBinding({
          ownerModel: 'Space',
          organizationId: organization.id,
          spaceId: space.id,
          sourceModel: 'url',
          url: 'https://cdn.example.com/unknown.png',
          targetModel: 'Space',
          targetOrganizationId: organization.id,
          targetSpaceId: space.id,
          bindingType: 'unregisteredType',
        }),
      ).rejects.toThrow(/does not support this bindingType/);
    });

    it('maintains gapless order via orderedList, records AuditLog rows, and cascades on delete', async () => {
      const fileA = await createFile(ownerFetch, '/api/v1/me/artifacts', 'a.png', {
        readAccess: 'public',
      });
      const fileB = await createFile(ownerFetch, '/api/v1/me/artifacts', 'b.png', {
        readAccess: 'public',
      });
      const fileC = await createFile(ownerFetch, '/api/v1/me/artifacts', 'c.png', {
        readAccess: 'public',
      });

      const b1 = (
        await createResourceBinding({
          ownerModel: 'Space',
          organizationId: organization.id,
          spaceId: space.id,
          sourceModel: 'Artifact',
          sourceArtifactId: fileA.id,
          targetModel: null,
          bindingType: null,
        })
      ).entity;
      const b2 = (
        await createResourceBinding({
          ownerModel: 'Space',
          organizationId: organization.id,
          spaceId: space.id,
          sourceModel: 'Artifact',
          sourceArtifactId: fileB.id,
          targetModel: null,
          bindingType: null,
        })
      ).entity;
      const b3 = (
        await createResourceBinding({
          ownerModel: 'Space',
          organizationId: organization.id,
          spaceId: space.id,
          sourceModel: 'Artifact',
          sourceArtifactId: fileC.id,
          targetModel: null,
          bindingType: null,
        })
      ).entity;
      expect([b1.order, b2.order, b3.order]).toEqual([1, 2, 3]);

      // Delete first item → remaining compact to 1, 2
      expect((await adminFetch(del(`/api/v1/resourceBinding/${b1.id}`))).status).toBe(204);
      const remaining = await db.resourceBinding.findMany({
        where: { ownerModel: 'Space', spaceId: space.id, targetModel: null },
        orderBy: { order: 'asc' },
      });
      expect(remaining.map((row) => ({ id: row.id, order: row.order }))).toEqual([
        { id: b2.id, order: 1 },
        { id: b3.id, order: 2 },
      ]);

      // Audit logs captured for ResourceBinding lifecycle with direct tenant context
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
      expect(await db.resourceBinding.findMany({ where: { spaceId: space.id } })).toHaveLength(0);
      expect(await db.artifact.findUnique({ where: { id: fileB.id } })).not.toBeNull();
    });

    it('collides on a target only while isUnique is true, and isUnique follows the registry', async () => {
      const logo = {
        ownerModel: 'Organization',
        organizationId: organization.id,
        targetModel: 'Organization',
        targetOrganizationId: organization.id,
        bindingType: 'logo',
        sourceModel: 'url',
        url: 'https://cdn.example.com/logo.png',
      } as const;
      await expect(createResourceBinding(logo)).rejects.toThrow(/isUnique/);

      setRulesCache('ResourceBinding', true);
      try {
        await createResourceBinding({ ...logo, isUnique: true });
        await createResourceBinding({ ...logo, isUnique: false });
        await createResourceBinding({ ...logo, isUnique: false });
        await expect(createResourceBinding({ ...logo, isUnique: true })).rejects.toMatchObject({
          code: 'P2002',
        });
      } finally {
        clearRulesCache('ResourceBinding');
      }
    });

    it('an organization locks a logo on its space, and only the organization unsets it', async () => {
      const spaceOwner = (await createUser()).entity;
      const organizationUser = (
        await createOrganizationUser({ role: 'member' }, { organization, user: spaceOwner })
      ).entity;
      const spaceUser = (
        await createSpaceUser(
          { role: 'owner' },
          { organization, space, user: spaceOwner, organizationUser },
        )
      ).entity;
      const spaceOwnerFetch = createTestApp({
        mount,
        mockUser: spaceOwner,
        mockOrganizationUsers: [organizationUser],
        mockSpaceUsers: [spaceUser],
      }).fetch;
      const organizationAdminOnly = (await createUser()).entity;
      const adminOnlySeat = (
        await createOrganizationUser(
          { role: 'admin' },
          { organization, user: organizationAdminOnly },
        )
      ).entity;
      const organizationAdminOnlyFetch = createTestApp({
        mount,
        mockUser: organizationAdminOnly,
        mockOrganizationUsers: [adminOnlySeat],
      }).fetch;

      const logo = {
        bindingType: 'logo',
        sourceModel: 'url',
        url: 'https://cdn.example.com/logo.png',
      };
      const onSpace = {
        ...logo,
        targetModel: 'Space',
        targetOrganizationId: organization.id,
        targetSpaceId: space.id,
      };
      const organizationPath = `/api/v1/organization/${organization.id}/resourceBindings`;
      const spacePath = `/api/v1/space/${space.id}/resourceBindings`;

      const spaceLogo = await parseSuccessBody<ResourceBinding>(
        await spaceOwnerFetch(post(spacePath, logo)),
      );
      expect((await ownerFetch(post(organizationPath, onSpace))).status).toBe(409);
      expect((await ownerFetch(del(`/api/v1/resourceBinding/${spaceLogo.data.id}`))).status).toBe(
        204,
      );

      // An organization admin with no role on the space cannot act for it
      expect((await organizationAdminOnlyFetch(post(organizationPath, onSpace))).status).toBe(403);
      const locked = await parseSuccessBody<ResourceBinding>(
        await ownerFetch(post(organizationPath, onSpace)),
      );
      expect(locked.data).toMatchObject({
        ownerModel: 'Organization',
        spaceId: null,
        targetModel: 'Space',
        targetSpaceId: space.id,
      });

      expect((await spaceOwnerFetch(post(spacePath, logo))).status).toBe(409);
      const lockedPath = `/api/v1/resourceBinding/${locked.data.id}`;
      expect((await spaceOwnerFetch(del(lockedPath))).status).toBe(403);
      expect((await spaceOwnerFetch(patch(lockedPath, { order: 1 }))).status).toBe(403);
      // Nor can that organization admin change or remove what the organization owner set
      expect((await organizationAdminOnlyFetch(del(lockedPath))).status).toBe(403);
      expect((await organizationAdminOnlyFetch(patch(lockedPath, { order: 1 }))).status).toBe(403);
      const listed = await parseSuccessBody<ResourceBinding[]>(await anonFetch(get(spacePath)));
      expect(listed.data.map((row) => row.id)).toEqual([locked.data.id]);

      expect((await ownerFetch(del(lockedPath))).status).toBe(204);
      expect((await spaceOwnerFetch(post(spacePath, logo))).status).toBe(201);
    });

    it("an organization token acts on the organization's space, up to its own role", async () => {
      const onSpace = {
        bindingType: 'banner',
        sourceModel: 'url',
        url: 'https://cdn.example.com/banner.png',
        targetModel: 'Space',
        targetOrganizationId: organization.id,
        targetSpaceId: space.id,
      };
      for (const [role, status] of [
        ['admin', 403],
        ['owner', 201],
      ] as const) {
        const token = (
          await createToken({ ownerModel: 'Organization', role, userId: null }, { organization })
        ).entity;
        const { fetch: tokenFetch } = createTestApp({ mount, mockToken: token as never });
        const response = await tokenFetch(
          post(`/api/v1/organization/${organization.id}/resourceBindings`, onSpace),
        );
        expect(response.status).toBe(status);
      }
    });

    it("refuses a binding on someone else's slot at the row rules, whoever writes it", async () => {
      await expect(
        createResourceBinding({
          ownerModel: 'Organization',
          organizationId: organization.id,
          targetModel: 'OrganizationUser',
          targetOrganizationId: organization.id,
          targetUserId: member.id,
          bindingType: 'avatar',
          isUnique: true,
          sourceModel: 'url',
          url: 'https://cdn.example.com/squat.png',
        }),
      ).rejects.toThrow(/target must be the owner, or a space of the owner organization/);
    });

    it('refuses to bind an owner root container', async () => {
      const root = await db.artifact.findFirstOrThrow({
        where: { kind: 'root', ownerModel: 'User', userId: stranger.id },
      });
      const refused = await strangerFetch(
        post('/api/v1/me/resourceBindings', { sourceModel: 'Artifact', sourceArtifactId: root.id }),
      );
      expect(refused.status).toBe(422);
    });

    for (const change of ['private', 'deleted'] as const) {
      it(`restores an organization whose logo file was made ${change} by its owner`, async () => {
        const file = await createFile(strangerFetch, '/api/v1/me/artifacts', 'logo.png', {
          readAccess: 'public',
        });
        const bound = await parseSuccessBody<ResourceBinding>(
          await adminFetch(
            post(`/api/v1/organization/${organization.id}/resourceBindings`, {
              bindingType: 'logo',
              sourceModel: 'Artifact',
              sourceArtifactId: file.id,
            }),
          ),
        );
        if (change === 'private') {
          const placement = await db.artifactPlacement.findFirstOrThrow({
            where: { artifactId: file.id },
          });
          const narrowed = await strangerFetch(
            patch(`/api/v1/artifactPlacement/${placement.id}`, { readAccess: 'private' }),
          );
          expect(narrowed.status).toBe(200);
        } else {
          await db.artifact.update({ where: { id: file.id }, data: { deletedAt: new Date() } });
        }

        await db.organization.update({
          where: { id: organization.id },
          data: { deletedAt: new Date() },
        });
        const [revived] = await revive(db.organization, { id: organization.id });
        expect(revived?.deletedAt).toBeNull();
        expect(
          await db.resourceBinding.findUnique({ where: { id: bound.data.id } }),
        ).not.toBeNull();
      });
    }
  });
});
