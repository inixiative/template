import { beforeEach, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { db } from '@template/db';
import type {
  Artifact,
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import { AuditSubjectModel, FileVersionStatus } from '@template/db/generated/client/enums';
import {
  createArtifactPermission,
  createFileVersion,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import {
  FILE_MAX_BYTES,
  FILE_MAX_PENDING_VERSIONS,
  FILE_PENDING_GRACE_SECONDS,
  FILE_PRESIGN_EXPIRES_SECONDS,
  fileStorageKey,
  fileStorageKeyNamespace,
} from '@template/shared/artifact';
import { storage } from '#/lib/storage';
import { auditActorMiddleware } from '#/middleware/auth/auditActorMiddleware';
import { auditHistoryWhere } from '#/modules/admin/auditLog/queries/auditHistoryWhere';
import { artifactRouter } from '#/modules/artifact';
import { artifactPermissionRouter } from '#/modules/artifactPermission';
import { artifactPlacementRouter } from '#/modules/artifactPlacement';
import { fileVersionRouter } from '#/modules/fileVersion';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { spaceRouter } from '#/modules/space';
import { spaceUserRouter } from '#/modules/spaceUser';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, patch, post } from '#tests/utils/request';

const mount: MountFn[] = [
  (app) => {
    app.use('*', auditActorMiddleware);
    app.route('/api/v1/artifact', artifactRouter);
    app.route('/api/v1/artifactPlacement', artifactPlacementRouter);
    app.route('/api/v1/artifactPermission', artifactPermissionRouter);
    app.route('/api/v1/fileVersion', fileVersionRouter);
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/organizationUser', organizationUserRouter);
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/spaceUser', spaceUserRouter);
  },
];

type Fetch = ReturnType<typeof createTestApp>['fetch'];

type UploadInitPayload = {
  fileVersion: {
    id: string;
    artifactId: string;
    version: number;
    contentType: string;
    size: number;
    sha256: string | null;
    status: FileVersionStatus;
    revertedFrom: number | null;
    description: string | null;
    key?: string;
  };
  upload: {
    url: string;
    fields: Record<string, string>;
    expiresAt: string;
  };
};

type DownloadPayload = {
  url: string;
  expiresAt: string;
  version: number;
  contentType: string;
  size: number;
  sha256: string | null;
  name: string;
};

const sha256Hex = (data: string | Uint8Array): string =>
  createHash('sha256').update(data).digest('hex');

const postToPresignedUrl = async (
  upload: UploadInitPayload['upload'],
  body: string | Uint8Array,
  contentType: string,
) => {
  const formData = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) formData.append(key, value);
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  formData.append('file', new Blob([bytes], { type: contentType }));
  const resp = await fetch(upload.url, { method: 'POST', body: formData });
  expect(resp.status).toBe(204);
};

describe('file versions, storage uploads, and downloads (FEAT-029)', () => {
  let organization: Organization;
  let space: Space;
  let admin: User;
  let adminSeat: OrganizationUser;
  let adminSpaceSeat: SpaceUser;
  let member: User;
  let memberSeat: OrganizationUser;
  let viewer: User;
  let viewerSeat: OrganizationUser;
  let outsider: User;
  let adminFetch: Fetch;
  let memberFetch: Fetch;
  let viewerFetch: Fetch;
  let outsiderFetch: Fetch;
  let anonymousFetch: Fetch;

  const createFileArtifact = async (
    fetchFn: Fetch,
    path: string,
    extra: Record<string, unknown> = {},
  ) => {
    const resp = await fetchFn(post(path, { kind: 'file', name: 'report.txt', ...extra }));
    expect(resp.status).toBe(201);
    return (await parseSuccessBody<Artifact>(resp)).data;
  };

  const uploadAndConfirmVersion = async (
    fetchFn: Fetch,
    artifactId: string,
    content: string,
    contentType = 'text/plain',
    description?: string,
  ) => {
    const bytes = new TextEncoder().encode(content);
    const initResp = await fetchFn(
      post(`/api/v1/artifact/${artifactId}/fileVersions`, {
        contentType,
        size: bytes.byteLength,
        ...(description !== undefined ? { description } : {}),
      }),
    );
    expect(initResp.status).toBe(201);
    const init = (await parseSuccessBody<UploadInitPayload>(initResp)).data;
    expect(init.fileVersion.key).toBeUndefined();
    expect(init.fileVersion.status).toBe(FileVersionStatus.pending);
    expect(init.fileVersion.description).toBe(description?.trim() || null);

    await postToPresignedUrl(init.upload, bytes, contentType);

    const confirmResp = await fetchFn(
      post(`/api/v1/fileVersion/${init.fileVersion.id}/confirm`, {
        sha256: sha256Hex(bytes),
      }),
    );
    expect(confirmResp.status).toBe(200);
    const confirmed = (await parseSuccessBody<UploadInitPayload['fileVersion']>(confirmResp)).data;
    expect(confirmed.key).toBeUndefined();
    expect(confirmed.status).toBe(FileVersionStatus.active);
    expect(confirmed.sha256).toBe(sha256Hex(bytes));
    expect(confirmed.description).toBe(description?.trim() || null);
    return { init, confirmed };
  };

  beforeEach(async () => {
    const adminMembership = await createOrganizationUser({ role: 'admin' });
    organization = adminMembership.context.organization;
    admin = adminMembership.context.user;
    adminSeat = adminMembership.entity;

    space = (await createSpace({}, { organization })).entity;
    adminSpaceSeat = (
      await createSpaceUser(
        { role: 'admin' },
        { organization, space, user: admin, organizationUser: adminSeat },
      )
    ).entity;

    const memberMembership = await createOrganizationUser({ role: 'member' }, { organization });
    member = memberMembership.context.user;
    memberSeat = memberMembership.entity;

    const viewerMembership = await createOrganizationUser({ role: 'viewer' }, { organization });
    viewer = viewerMembership.context.user;
    viewerSeat = viewerMembership.entity;

    outsider = (await createUser()).entity;

    adminFetch = createTestApp({
      mockUser: admin,
      mockOrganizationUsers: [adminSeat],
      mockSpaceUsers: [adminSpaceSeat],
      mount,
    }).fetch;
    memberFetch = createTestApp({
      mockUser: member,
      mockOrganizationUsers: [memberSeat],
      mount,
    }).fetch;
    viewerFetch = createTestApp({
      mockUser: viewer,
      mockOrganizationUsers: [viewerSeat],
      mount,
    }).fetch;
    outsiderFetch = createTestApp({ mockUser: outsider, mount }).fetch;
    anonymousFetch = createTestApp({ mount }).fetch;
  });

  it('supports create → presigned POST → confirm → detail → download across all 5 owners and blocks outsiders', async () => {
    const ownerPaths = [
      '/api/v1/me/artifacts',
      `/api/v1/organization/${organization.id}/artifacts`,
      `/api/v1/space/${space.id}/artifacts`,
      `/api/v1/organizationUser/${adminSeat.id}/artifacts`,
      `/api/v1/spaceUser/${adminSpaceSeat.id}/artifacts`,
    ];

    for (const path of ownerPaths) {
      const artifact = await createFileArtifact(adminFetch, path, { name: 'hello.txt' });
      const { confirmed } = await uploadAndConfirmVersion(
        adminFetch,
        artifact.id,
        `body:${path}`,
        'text/plain',
        `Initial upload for ${path}`,
      );

      const dbRow = await db.fileVersion.findUniqueOrThrow({ where: { id: confirmed.id } });
      expect(dbRow.key).toStartWith(`${fileStorageKeyNamespace.object}/`);
      expect(await storage.headObject({ bucket: 'user', key: dbRow.key })).not.toBeNull();
      expect(
        await storage.headObject({
          bucket: 'user',
          key: fileStorageKey(fileStorageKeyNamespace.upload, confirmed.id),
        }),
      ).toBeNull();

      // GET /artifact/:id exposes inline active fileVersions without key
      const detailResp = await adminFetch(get(`/api/v1/artifact/${artifact.id}`));
      expect(detailResp.status).toBe(200);
      const detail = (
        await parseSuccessBody<{ fileVersions: UploadInitPayload['fileVersion'][] }>(detailResp)
      ).data;
      expect(detail.fileVersions).toHaveLength(1);
      expect(detail.fileVersions[0]?.id).toBe(confirmed.id);
      expect(detail.fileVersions[0]?.description).toBe(`Initial upload for ${path}`);
      expect(detail.fileVersions[0]?.key).toBeUndefined();

      // GET /artifact/:id/download returns exact latest bytes
      const downloadResp = await adminFetch(get(`/api/v1/artifact/${artifact.id}/download`));
      expect(downloadResp.status).toBe(200);
      const download = (await parseSuccessBody<DownloadPayload>(downloadResp)).data;
      expect(download.version).toBe(1);
      expect(download.name).toBe('hello.txt');
      expect(download.sha256).toBe(confirmed.sha256);
      const fetched = await fetch(download.url);
      expect(fetched.status).toBe(200);
      expect(await fetched.text()).toBe(`body:${path}`);

      // GET /fileVersion/:id/download returns exact version bytes
      const versionDownloadResp = await adminFetch(
        get(`/api/v1/fileVersion/${confirmed.id}/download`),
      );
      expect(versionDownloadResp.status).toBe(200);
      const versionDownload = (await parseSuccessBody<DownloadPayload>(versionDownloadResp)).data;
      expect(versionDownload.version).toBe(1);
      expect(await (await fetch(versionDownload.url)).text()).toBe(`body:${path}`);
    }

    // Outsider cannot create file artifacts on org, space, or member workspaces
    for (const forbiddenPath of ownerPaths.slice(1)) {
      const resp = await outsiderFetch(
        post(forbiddenPath, { kind: 'file', name: 'uninvited.txt' }),
      );
      expect(resp.status).toBe(403);
    }

    // Folder artifacts reject file operations with 422
    const folderResp = await adminFetch(
      post(`/api/v1/organization/${organization.id}/artifacts`, { kind: 'folder', name: 'docs' }),
    );
    const folder = (await parseSuccessBody<Artifact>(folderResp)).data;
    expect(
      (
        await adminFetch(
          post(`/api/v1/artifact/${folder.id}/fileVersions`, {
            contentType: 'text/plain',
            size: 10,
          }),
        )
      ).status,
    ).toBe(422);
    expect((await adminFetch(get(`/api/v1/artifact/${folder.id}/download`))).status).toBe(422);
    const folderDetail = (
      await parseSuccessBody<{ fileVersions: UploadInitPayload['fileVersion'][] }>(
        await adminFetch(get(`/api/v1/artifact/${folder.id}`)),
      )
    ).data;
    expect(folderDetail.fileVersions).toEqual([]);
  });

  it('prevents post-confirm presigned POST replay from overwriting immutable confirmed bytes', async () => {
    const file = await createFileArtifact(adminFetch, '/api/v1/me/artifacts', {
      name: 'contract.txt',
    });
    const { init, confirmed } = await uploadAndConfirmVersion(adminFetch, file.id, 'ORIGINAL-123');

    // Attacker replays the still-unexpired presigned POST with same-size tampered bytes
    await postToPresignedUrl(init.upload, 'TAMPERED-999', 'text/plain');

    const download = (
      await parseSuccessBody<DownloadPayload>(
        await adminFetch(get(`/api/v1/artifact/${file.id}/download`)),
      )
    ).data;
    const fetched = await fetch(download.url);
    expect(await fetched.text()).toBe('ORIGINAL-123');
    expect(download.sha256).toBe(confirmed.sha256);
  });

  it('handles confirm validation errors, terminal failure on SHA-256 mismatch, idempotency, and concurrent confirms', async () => {
    const file = await createFileArtifact(adminFetch, '/api/v1/me/artifacts');

    // v1: confirm before uploading bytes -> 404 from storage error boundary (stays pending)
    const v1Init = (
      await parseSuccessBody<UploadInitPayload>(
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, {
            contentType: 'text/plain',
            size: 5,
          }),
        ),
      )
    ).data;
    expect(
      (await adminFetch(post(`/api/v1/fileVersion/${v1Init.fileVersion.id}/confirm`, {}))).status,
    ).toBe(404);
    // Downloading a pending version returns 404
    expect(
      (await adminFetch(get(`/api/v1/fileVersion/${v1Init.fileVersion.id}/download`))).status,
    ).toBe(404);

    // Upload bytes for v1 and confirm with wrong sha256 -> 422 AND marks failed (terminal)
    await postToPresignedUrl(v1Init.upload, 'hello', 'text/plain');
    expect(
      (
        await adminFetch(
          post(`/api/v1/fileVersion/${v1Init.fileVersion.id}/confirm`, {
            sha256: '0'.repeat(64),
          }),
        )
      ).status,
    ).toBe(422);
    const failedRow = await db.fileVersion.findUniqueOrThrow({
      where: { id: v1Init.fileVersion.id },
    });
    expect(failedRow.status).toBe(FileVersionStatus.failed);
    // Retrying confirm on failed row returns 409 immediately without re-streaming
    expect(
      (await adminFetch(post(`/api/v1/fileVersion/${v1Init.fileVersion.id}/confirm`, {}))).status,
    ).toBe(409);

    // v2: concurrent confirms on the same pending version both succeed cleanly and match
    const v2Init = (
      await parseSuccessBody<UploadInitPayload>(
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, {
            contentType: 'text/plain',
            size: 6,
          }),
        ),
      )
    ).data;
    await postToPresignedUrl(v2Init.upload, 'second', 'text/plain');
    const [c1, c2] = await Promise.all([
      adminFetch(
        post(`/api/v1/fileVersion/${v2Init.fileVersion.id}/confirm`, {
          sha256: sha256Hex('second'),
        }),
      ),
      adminFetch(
        post(`/api/v1/fileVersion/${v2Init.fileVersion.id}/confirm`, {
          sha256: sha256Hex('second'),
        }),
      ),
    ]);
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    // Idempotent confirm with wrong sha256 -> 422
    expect(
      (
        await adminFetch(
          post(`/api/v1/fileVersion/${v2Init.fileVersion.id}/confirm`, {
            sha256: 'f'.repeat(64),
          }),
        )
      ).status,
    ).toBe(422);
  });

  it('caps pending uploads per file, validates size bounds, allocates monotonic versions across soft-deletes, and reverts cleanly', async () => {
    const file = await createFileArtifact(adminFetch, '/api/v1/me/artifacts');

    // Size bounds
    expect(
      (
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, { contentType: 'text/plain', size: 0 }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, {
            contentType: 'text/plain',
            size: FILE_MAX_BYTES + 1,
          }),
        )
      ).status,
    ).toBe(422);

    const expiredAt = new Date(
      Date.now() - (FILE_PRESIGN_EXPIRES_SECONDS + FILE_PENDING_GRACE_SECONDS + 10) * 1000,
    );
    await createFileVersion({
      artifactId: file.id,
      version: 1,
      status: FileVersionStatus.pending,
      createdAt: expiredAt,
    });

    const responses = await Promise.all(
      Array.from({ length: FILE_MAX_PENDING_VERSIONS }, () =>
        adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, { contentType: 'text/plain', size: 4 }),
        ),
      ),
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    const allocatedPayloads = await Promise.all(
      responses.map((r) => parseSuccessBody<UploadInitPayload>(r)),
    );
    const allocated = allocatedPayloads
      .map((b) => b.data.fileVersion.version)
      .sort((a, b) => a - b);
    expect(allocated).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const pendingV2Id = allocatedPayloads.find((b) => b.data.fileVersion.version === 2)!.data
      .fileVersion.id;

    expect(
      (
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, { contentType: 'text/plain', size: 4 }),
        )
      ).status,
    ).toBe(422);

    await db.fileVersion.updateManyAndReturn({
      where: { artifactId: file.id, version: 11 },
      data: { deletedAt: new Date() },
    });
    const { confirmed: v12 } = await uploadAndConfirmVersion(
      adminFetch,
      file.id,
      'twelve',
      'text/plain',
      'v12 note',
    );
    expect(v12.version).toBe(12);
    const { confirmed: v13 } = await uploadAndConfirmVersion(adminFetch, file.id, 'thirteen');
    expect(v13.version).toBe(13);

    const revertResp = await adminFetch(
      post(`/api/v1/fileVersion/${v12.id}/revert`, { description: 'Roll back to v12' }),
    );
    expect(revertResp.status).toBe(200);
    const v14 = (await parseSuccessBody<UploadInitPayload['fileVersion']>(revertResp)).data;
    expect(v14.version).toBe(14);
    expect(v14.revertedFrom).toBe(12);
    expect(v14.description).toBe('Roll back to v12');
    expect(v14.sha256).toBe(v12.sha256);

    const [row12, row14] = await Promise.all([
      db.fileVersion.findUniqueOrThrow({ where: { id: v12.id } }),
      db.fileVersion.findUniqueOrThrow({ where: { id: v14.id } }),
    ]);
    expect(row14.key).toBe(row12.key);

    expect((await adminFetch(post(`/api/v1/fileVersion/${pendingV2Id}/revert`, {}))).status).toBe(
      422,
    );

    // Bodiless revert succeeds with null description
    const bodilessRevertResp = await adminFetch(
      new Request(`http://t/api/v1/fileVersion/${v13.id}/revert`, { method: 'POST' }),
    );
    expect(bodilessRevertResp.status).toBe(200);
    const v15 = (await parseSuccessBody<UploadInitPayload['fileVersion']>(bodilessRevertResp)).data;
    expect(v15.version).toBe(15);
    expect(v15.revertedFrom).toBe(13);
    expect(v15.description).toBeNull();
  });

  it('enforces fromVersion on detail, download, revert, confirm, copy, and grant create/update (B1 & H1)', async () => {
    const file = await createFileArtifact(
      adminFetch,
      `/api/v1/organization/${organization.id}/artifacts`,
      { name: 'tiered.txt' },
    );
    const { confirmed: v1 } = await uploadAndConfirmVersion(
      adminFetch,
      file.id,
      'v1-secret',
      'text/plain',
      'secret note',
    );
    const { confirmed: v2 } = await uploadAndConfirmVersion(
      adminFetch,
      file.id,
      'v2-visible',
      'text/plain',
      'visible note',
    );
    await uploadAndConfirmVersion(adminFetch, file.id, 'v3-latest', 'text/plain', 'latest note');

    // Grant member admin role starting at fromVersion = 2
    const grantResp = await adminFetch(
      post(`/api/v1/artifact/${file.id}/artifactPermissions`, {
        granteeModel: 'OrganizationUser',
        granteeOrganizationId: organization.id,
        granteeUserId: member.id,
        role: 'admin',
        fromVersion: 2,
      }),
    );
    expect(grantResp.status).toBe(201);
    const memberGrant = (await parseSuccessBody<{ id: string }>(grantResp)).data;

    // B1: member cannot widen their own grant to fromVersion 1 OR mint a grant below 2
    expect(
      (await memberFetch(patch(`/api/v1/artifactPermission/${memberGrant.id}`, { fromVersion: 1 })))
        .status,
    ).toBe(403);
    expect(
      (
        await memberFetch(
          post(`/api/v1/artifact/${file.id}/artifactPermissions`, {
            granteeModel: 'User',
            granteeUserId: outsider.id,
            role: 'viewer',
            fromVersion: 1,
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await memberFetch(
          post(`/api/v1/artifact/${file.id}/artifactPermissions`, {
            granteeModel: 'User',
            granteeUserId: outsider.id,
            role: 'viewer',
            fromVersion: 2,
          }),
        )
      ).status,
    ).toBe(201);

    const publicOrgFolder = (
      await parseSuccessBody<Artifact>(
        await adminFetch(
          post(`/api/v1/organization/${organization.id}/artifacts`, {
            kind: 'folder',
            name: 'public-folder',
            readAccess: 'public',
          }),
        ),
      )
    ).data;
    await createArtifactPermission({
      artifactId: publicOrgFolder.id,
      granteeModel: 'OrganizationUser',
      granteeOrganizationId: organization.id,
      granteeUserId: member.id,
      role: 'admin',
    });
    expect(
      (
        await memberFetch(
          post(`/api/v1/artifact/${file.id}/artifactPlacements`, {
            containerArtifactId: publicOrgFolder.id,
          }),
        )
      ).status,
    ).toBe(403);
    const privatePlacementResp = await memberFetch(
      post(`/api/v1/artifact/${file.id}/artifactPlacements`, {
        containerArtifactId: publicOrgFolder.id,
        readAccess: 'private',
      }),
    );
    expect(privatePlacementResp.status).toBe(201);
    const privatePlacement = (await parseSuccessBody<{ id: string }>(privatePlacementResp)).data;
    expect(
      (
        await memberFetch(
          patch(`/api/v1/artifactPlacement/${privatePlacement.id}`, { readAccess: 'public' }),
        )
      ).status,
    ).toBe(403);

    // H1: member cannot read, confirm-oracle, download, or revert v1
    expect((await memberFetch(get(`/api/v1/fileVersion/${v1.id}/download`))).status).toBe(403);
    expect((await memberFetch(post(`/api/v1/fileVersion/${v1.id}/confirm`, {}))).status).toBe(403);
    expect((await memberFetch(post(`/api/v1/fileVersion/${v1.id}/revert`, {}))).status).toBe(403);

    // GET /artifact/:id inline fileVersions shows only v2 and v3 for member (newest first)
    const memberDetailResp = await memberFetch(get(`/api/v1/artifact/${file.id}`));
    expect(memberDetailResp.status).toBe(200);
    const memberVersions = (
      await parseSuccessBody<{ fileVersions: UploadInitPayload['fileVersion'][] }>(memberDetailResp)
    ).data.fileVersions;
    expect(memberVersions.map((v) => v.version)).toEqual([3, 2]);
    expect(memberVersions.map((v) => v.description)).toEqual(['latest note', 'visible note']);
    expect(memberVersions.every((v) => v.key === undefined)).toBe(true);

    // Default copy (includeHistory: false) copies ONLY the latest readable active version as v1
    const defaultCopyResp = await memberFetch(post(`/api/v1/artifact/${file.id}/copy`, {}));
    expect(defaultCopyResp.status).toBe(200);
    const defaultCopied = (await parseSuccessBody<Artifact>(defaultCopyResp)).data;
    const defaultCopiedRows = await db.fileVersion.findMany({
      where: { artifactId: defaultCopied.id },
      orderBy: { version: 'asc' },
    });
    expect(
      defaultCopiedRows.map((r) => [r.version, r.status, r.revertedFrom, r.description]),
    ).toEqual([[1, 'active', null, 'latest note']]);
    const defaultCopiedDownload = (
      await parseSuccessBody<DownloadPayload>(
        await memberFetch(get(`/api/v1/artifact/${defaultCopied.id}/download`)),
      )
    ).data;
    expect(await (await fetch(defaultCopiedDownload.url)).text()).toBe('v3-latest');

    // Copy with includeHistory: true copies ONLY v2 and v3 (respecting fromVersion), preserving descriptions
    const historyCopyResp = await memberFetch(
      post(`/api/v1/artifact/${file.id}/copy`, { includeHistory: true }),
    );
    expect(historyCopyResp.status).toBe(200);
    const historyCopied = (await parseSuccessBody<Artifact>(historyCopyResp)).data;
    const historyCopiedRows = await db.fileVersion.findMany({
      where: { artifactId: historyCopied.id },
      orderBy: { version: 'asc' },
    });
    expect(historyCopiedRows.map((r) => [r.version, r.status, r.description])).toEqual([
      [2, 'active', 'visible note'],
      [3, 'active', 'latest note'],
    ]);
    const historyCopiedDownload = (
      await parseSuccessBody<DownloadPayload>(
        await memberFetch(get(`/api/v1/artifact/${historyCopied.id}/download`)),
      )
    ).data;
    expect(await (await fetch(historyCopiedDownload.url)).text()).toBe('v3-latest');

    // Viewer cannot mutate versions, and pending versions never appear in inline fileVersions
    await createArtifactPermission({
      artifactId: file.id,
      granteeModel: 'OrganizationUser',
      granteeOrganizationId: organization.id,
      granteeUserId: viewer.id,
      role: 'viewer',
      fromVersion: 1,
    });
    const pendingInit = (
      await parseSuccessBody<UploadInitPayload>(
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, { contentType: 'text/plain', size: 4 }),
        ),
      )
    ).data;
    expect(
      (
        await viewerFetch(
          post(`/api/v1/artifact/${file.id}/fileVersions`, { contentType: 'text/plain', size: 4 }),
        )
      ).status,
    ).toBe(403);
    expect(
      (await viewerFetch(post(`/api/v1/fileVersion/${pendingInit.fileVersion.id}/confirm`, {})))
        .status,
    ).toBe(403);
    expect((await viewerFetch(post(`/api/v1/fileVersion/${v2.id}/revert`, {}))).status).toBe(403);
    const viewerDetail = (
      await parseSuccessBody<{ fileVersions: UploadInitPayload['fileVersion'][] }>(
        await viewerFetch(get(`/api/v1/artifact/${file.id}`)),
      )
    ).data;
    expect(viewerDetail.fileVersions.map((v) => v.version)).toEqual([3, 2, 1]);

    // Expired fromVersion=1 grant (inherited via a parent folder) does not defeat active fromVersion=2 grant
    const parentFolderResp = await adminFetch(
      post(`/api/v1/organization/${organization.id}/artifacts`, {
        kind: 'folder',
        name: 'parent-folder',
      }),
    );
    const parentFolder = (await parseSuccessBody<Artifact>(parentFolderResp)).data;
    expect(
      (
        await adminFetch(
          post(`/api/v1/artifact/${file.id}/artifactPlacements`, {
            containerArtifactId: parentFolder.id,
          }),
        )
      ).status,
    ).toBe(201);
    await createArtifactPermission({
      artifactId: parentFolder.id,
      granteeModel: 'User',
      granteeUserId: outsider.id,
      role: 'viewer',
      fromVersion: 1,
      expiresAt: new Date(Date.now() - 60_000),
    });
    expect((await outsiderFetch(get(`/api/v1/fileVersion/${v1.id}/download`))).status).toBe(403);
    expect((await outsiderFetch(get(`/api/v1/fileVersion/${v2.id}/download`))).status).toBe(200);
  });

  it('serves public files anonymously, blocks private/tenant files anonymously, and forces attachment on scriptable MIME types', async () => {
    const publicSvg = await createFileArtifact(
      adminFetch,
      `/api/v1/organization/${organization.id}/artifacts`,
      { name: 'logo.svg', readAccess: 'public' },
    );
    await uploadAndConfirmVersion(
      adminFetch,
      publicSvg.id,
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      'image/svg+xml',
    );

    const publicPng = await createFileArtifact(
      adminFetch,
      `/api/v1/organization/${organization.id}/artifacts`,
      { name: 'photo.png', readAccess: 'public' },
    );
    const { confirmed: publicPngV1 } = await uploadAndConfirmVersion(
      adminFetch,
      publicPng.id,
      'PNG-BYTES',
      'image/png',
    );

    const privateFile = await createFileArtifact(
      adminFetch,
      `/api/v1/organization/${organization.id}/artifacts`,
      { name: 'secret.txt' },
    );
    const { confirmed: privateV1 } = await uploadAndConfirmVersion(
      adminFetch,
      privateFile.id,
      'SECRET',
    );

    // Anonymous download on private file -> 403 (both artifact and fileVersion endpoints)
    expect((await anonymousFetch(get(`/api/v1/artifact/${privateFile.id}/download`))).status).toBe(
      403,
    );
    expect((await anonymousFetch(get(`/api/v1/fileVersion/${privateV1.id}/download`))).status).toBe(
      403,
    );
    // Internal fields (key, sha256) are rejected by ?lookup= with 400
    expect(
      (await anonymousFetch(get(`/api/v1/fileVersion/${privateV1.sha256}/download?lookup=sha256`)))
        .status,
    ).toBe(400);

    // Anonymous download on public SVG with ?disposition=inline -> forced attachment!
    const svgDownloadResp = await anonymousFetch(
      get(`/api/v1/artifact/${publicSvg.id}/download?disposition=inline`),
    );
    expect(svgDownloadResp.status).toBe(200);
    const svgDownload = (await parseSuccessBody<DownloadPayload>(svgDownloadResp)).data;
    const svgFetch = await fetch(svgDownload.url);
    expect(svgFetch.status).toBe(200);
    expect(svgFetch.headers.get('content-disposition')).toStartWith('attachment;');
    expect(svgFetch.headers.get('content-type')).toBe('image/svg+xml');

    // Anonymous download on public PNG with ?disposition=inline -> inline! (via /fileVersion/:id/download too)
    const pngDownloadResp = await anonymousFetch(
      get(`/api/v1/fileVersion/${publicPngV1.id}/download?disposition=inline`),
    );
    expect(pngDownloadResp.status).toBe(200);
    const pngDownload = (await parseSuccessBody<DownloadPayload>(pngDownloadResp)).data;
    const pngFetch = await fetch(pngDownload.url);
    expect(pngFetch.status).toBe(200);
    expect(pngFetch.headers.get('content-disposition')).toStartWith('inline;');
    expect(pngFetch.headers.get('content-type')).toBe('image/png');
  });

  it('records FileVersion audit logs under the parent Artifact tenant context and history', async () => {
    const file = await createFileArtifact(
      adminFetch,
      `/api/v1/organization/${organization.id}/artifacts`,
      { name: 'audited.txt' },
    );
    await uploadAndConfirmVersion(adminFetch, file.id, 'audit-v1');

    const historyRows = await db.auditLog.findMany({
      where: auditHistoryWhere({ model: AuditSubjectModel.Artifact, id: file.id }),
      orderBy: { createdAt: 'asc' },
    });
    const fileVersionLogs = historyRows.filter(
      (row) => row.subjectModel === AuditSubjectModel.FileVersion,
    );
    expect(fileVersionLogs.length).toBeGreaterThanOrEqual(2); // create (pending) + update (active)
    expect(fileVersionLogs.every((row) => row.contextOrganizationId === organization.id)).toBe(
      true,
    );
  });
});
