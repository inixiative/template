import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { db, revive } from '@template/db';
import {
  ArtifactKind,
  ArtifactOwnerModel,
  ContactOwnerModel,
  InquiryResourceModel,
  InquiryStatus,
} from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import {
  cleanupTouchedTables,
  createContact,
  createInquiry,
  createIntegration,
  createIntegrationResource,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createProjectIntegrationResource,
  createSession,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';

import * as emitModule from '#/appEvents/emit';

const spaceById = (id: string) => db.withDeleted(() => db.space.findUnique({ where: { id } }));
const contactById = (id: string) => db.withDeleted(() => db.contact.findUnique({ where: { id } }));

const createOrganizationWithSpaceAndContact = async () => {
  const { entity: org } = await createOrganization();
  const { entity: space } = await createSpace({}, { organization: org });
  const { entity: contact } = await createContact(
    { ownerModel: ContactOwnerModel.Space },
    { space },
  );
  return { org, space, contact };
};

const tombstoneOrg = (id: string) =>
  db.organization.update({ where: { id }, data: { deletedAt: new Date() } });
const reviveOrg = (id: string) => revive(db.organization, { id });

describe('softDeleteCascade hook', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('tombstones column-bearing descendants recursively with the parent timestamp', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();

    const deleted = await tombstoneOrg(org.id);

    expect((await spaceById(space.id))?.deletedAt).toEqual(deleted.deletedAt);
    expect((await contactById(contact.id))?.deletedAt).toEqual(deleted.deletedAt);
  });

  it('revive restores exactly the subtree that died with the parent', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();

    await tombstoneOrg(org.id);
    await reviveOrg(org.id);

    expect((await spaceById(space.id))?.deletedAt).toBeNull();
    expect((await contactById(contact.id))?.deletedAt).toBeNull();
  });

  it('restores the matching subtree inside a transaction opened before withDeleted', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();
    await tombstoneOrg(org.id);
    const { entity: user } = await createUser();
    await auditActorContext.scope({ ...nullAuditActor, actorUserId: user.id }, () =>
      db.txn(async () => {
        expect(await db.space.findUnique({ where: { id: space.id } })).toBeNull();
        await reviveOrg(org.id);
        expect(await db.space.findUnique({ where: { id: space.id } })).toMatchObject({
          deletedAt: null,
        });
        expect(await db.contact.findUnique({ where: { id: contact.id } })).toMatchObject({
          deletedAt: null,
        });
      }),
    );
  });

  it('a revive written as a set operation restores the subtree too', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();

    await tombstoneOrg(org.id);
    await db.withDeleted(() =>
      db.organization.updateManyAndReturn({
        where: { id: org.id, deletedAt: { not: null } },
        data: { deletedAt: { set: null } },
      }),
    );

    expect((await spaceById(space.id))?.deletedAt).toBeNull();
    expect((await contactById(contact.id))?.deletedAt).toBeNull();
  });

  it('a child deleted independently keeps its own timestamp and stays dead through revive', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();
    const { entity: survivor } = await createContact(
      { ownerModel: ContactOwnerModel.Space },
      { space },
    );

    const independent = await db.contact.update({
      where: { id: contact.id },
      data: { deletedAt: new Date('2026-01-01T00:00:00Z') },
    });

    await tombstoneOrg(org.id);
    await reviveOrg(org.id);

    expect((await spaceById(space.id))?.deletedAt).toBeNull();
    expect((await contactById(survivor.id))?.deletedAt).toBeNull();
    expect((await contactById(contact.id))?.deletedAt).toEqual(independent.deletedAt);
  });

  it('re-tombstoning an already-deleted row does not re-cascade', async () => {
    const { org, space } = await createOrganizationWithSpaceAndContact();

    await tombstoneOrg(org.id);
    const spaceDeletedAt = (await spaceById(space.id))?.deletedAt;

    await db.withDeleted(() =>
      db.organization.update({
        where: { id: org.id },
        data: { deletedAt: new Date('2027-01-01T00:00:00Z') },
      }),
    );

    expect((await spaceById(space.id))?.deletedAt).toEqual(spaceDeletedAt);
  });

  it('an ordinary update that never touches deletedAt does not cascade', async () => {
    const { org, space } = await createOrganizationWithSpaceAndContact();

    await db.organization.update({ where: { id: org.id }, data: { name: 'renamed' } });

    expect((await spaceById(space.id))?.deletedAt).toBeNull();
  });

  it("a party's tombstone cancels its open inquiries without burying them, and leaves its closed ones (Aron, 2026-11-16)", async () => {
    const { entity: sender } = await createOrganization();
    const { entity: target } = await createUser();
    const parties = {
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: sender.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: target.id,
    };
    const { entity: open } = await createInquiry({ ...parties, status: InquiryStatus.sent });
    const { entity: decided } = await createInquiry({ ...parties, status: InquiryStatus.denied });

    const emitted: Array<{ name: string; id: string; status: string }> = [];
    const originalEmit = emitModule.emitAppEvent;
    const emitSpy = spyOn(emitModule, 'emitAppEvent').mockImplementation((async (name, data) => {
      const payload = data as { id: string; status: string };
      emitted.push({ name, id: payload.id, status: payload.status });
      return originalEmit(name, data);
    }) as typeof emitModule.emitAppEvent);

    try {
      await db.organization.update({ where: { id: sender.id }, data: { deletedAt: new Date() } });

      const read = (id: string) =>
        db.withDeleted(() => db.inquiry.findUniqueOrThrow({ where: { id } }));
      expect(await read(open.id)).toMatchObject({
        status: InquiryStatus.canceled,
        expiresAt: null,
        deletedAt: null,
      });
      expect(await read(decided.id)).toMatchObject({
        status: InquiryStatus.denied,
        deletedAt: null,
      });
      expect(emitted).toEqual([
        { name: `${open.type}.canceled`, id: open.id, status: InquiryStatus.canceled },
      ]);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('revocation registry: tombstoning a user hard-deletes its sessions, and revive does not resurrect them', async () => {
    const { entity: user } = await createUser();
    const { entity: session } = await createSession({}, { user });

    await db.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    expect(await db.session.findUnique({ where: { id: session.id } })).toBeNull();

    await db.withDeleted(() =>
      db.user.update({ where: { id: user.id }, data: { deletedAt: null } }),
    );
    expect(await db.session.findUnique({ where: { id: session.id } })).toBeNull();
  });

  it('multi-parent guard: reviving one parent does not revive a child whose other parent is tombstoned', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    await createOrganizationUser({}, { organization, user });

    const t1 = new Date('2026-06-01T00:00:00.000Z');
    const t2 = new Date('2026-06-02T00:00:00.000Z');
    await db.organization.update({ where: { id: organization.id }, data: { deletedAt: t1 } });
    await db.user.update({ where: { id: user.id }, data: { deletedAt: t2 } });

    await reviveOrg(organization.id);

    const after = await db.withDeleted(() =>
      db.organizationUser.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
      }),
    );
    expect(after.deletedAt).toEqual(t1);
  });

  it('revives Space, OrganizationUser, SpaceUser, and original owner root artifacts in topological order without duplicating roots', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser({}, { organization, user });
    const { entity: space } = await createSpace({}, { organization });
    await createSpaceUser({}, { organization, organizationUser, space, user });

    const fetchOwnerRootArtifacts = async () =>
      db.artifact.findMany({
        where: {
          kind: ArtifactKind.root,
          OR: [
            { ownerModel: ArtifactOwnerModel.Organization, organizationId: organization.id },
            { ownerModel: ArtifactOwnerModel.Space, spaceId: space.id },
            {
              ownerModel: ArtifactOwnerModel.OrganizationUser,
              organizationId: organization.id,
              userId: user.id,
            },
            { ownerModel: ArtifactOwnerModel.SpaceUser, spaceId: space.id, userId: user.id },
          ],
        },
        select: { id: true, ownerModel: true },
        orderBy: { ownerModel: 'asc' },
      });

    const before = await fetchOwnerRootArtifacts();
    expect(before).toHaveLength(4);

    await tombstoneOrg(organization.id);
    await reviveOrg(organization.id);

    const spaceUser = await db.spaceUser.findUnique({
      where: {
        organizationId_spaceId_userId: {
          organizationId: organization.id,
          spaceId: space.id,
          userId: user.id,
        },
      },
    });
    expect(spaceUser?.deletedAt).toBeNull();
    expect(await fetchOwnerRootArtifacts()).toEqual(before);
  });

  it('diamond Integration revive revives ProjectIntegrationResource when Project is not-deleted, and leaves it tombstoned when Project is deleted', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
    });
    const { entity: project } = await createProject({ ownerModel: 'User' }, { user });
    const { entity: projectIntegration } = await createProjectIntegration(
      {},
      { project, integration },
    );
    const { entity: resource } = await createIntegrationResource({}, { integration });
    const { entity: link } = await createProjectIntegrationResource(
      { isIdentity: true },
      { project, integrationResource: resource, projectIntegration },
    );

    // Not-deleted Project: diamond revive revives ProjectIntegration, IntegrationResource, and ProjectIntegrationResource with isIdentity intact.
    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: new Date() } });
    await revive(db.integration, { id: integration.id });

    const revived = await db.projectIntegrationResource.findUniqueOrThrow({
      where: { id: link.id },
    });
    expect(revived.deletedAt).toBeNull();
    expect(revived.isIdentity).toBe(true);

    // Deleted Project: reviving Integration revives IntegrationResource, but keeps ProjectIntegration and ProjectIntegrationResource tombstoned.
    const t1 = new Date('2026-07-01T00:00:00.000Z');
    const t2 = new Date('2026-07-02T00:00:00.000Z');
    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: t1 } });
    await db.project.update({ where: { id: project.id }, data: { deletedAt: t2 } });

    await revive(db.integration, { id: integration.id });

    expect(
      (
        await db.withDeleted(() =>
          db.integrationResource.findUniqueOrThrow({ where: { id: resource.id } }),
        )
      ).deletedAt,
    ).toBeNull();
    expect(
      (
        await db.withDeleted(() =>
          db.projectIntegration.findUniqueOrThrow({ where: { id: projectIntegration.id } }),
        )
      ).deletedAt,
    ).toEqual(t1);
    expect(
      (
        await db.withDeleted(() =>
          db.projectIntegrationResource.findUniqueOrThrow({ where: { id: link.id } }),
        )
      ).deletedAt,
    ).toEqual(t1);
  });

  it('singleton-aware revive demotes colliding ProjectIntegrationResource.isIdentity instead of crashing, while preserving non-colliding singletons', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
    });
    const { entity: project } = await createProject({ ownerModel: 'User' }, { user });
    const { entity: projectIntegration } = await createProjectIntegration(
      {},
      { project, integration },
    );
    const { entity: resourceA } = await createIntegrationResource({}, { integration });
    const { entity: resourceB } = await createIntegrationResource({}, { integration });
    const { entity: linkA } = await createProjectIntegrationResource(
      { isIdentity: true },
      { project, integrationResource: resourceA, projectIntegration },
    );
    const { entity: linkB } = await createProjectIntegrationResource(
      { isIdentity: false },
      { project, integrationResource: resourceB, projectIntegration },
    );

    // Tombstone resourceA (takes linkA with isIdentity: true), promote linkB to identity,
    // then revive resourceA — linkA must revive cleanly demoted to isIdentity: false.
    await db.integrationResource.update({
      where: { id: resourceA.id },
      data: { deletedAt: new Date() },
    });
    await db.projectIntegrationResource.update({
      where: { id: linkB.id },
      data: { isIdentity: true },
    });

    await revive(db.integrationResource, { id: resourceA.id });

    const revivedA = await db.projectIntegrationResource.findUniqueOrThrow({
      where: { id: linkA.id },
    });
    const keptB = await db.projectIntegrationResource.findUniqueOrThrow({
      where: { id: linkB.id },
    });
    expect(revivedA.deletedAt).toBeNull();
    expect(revivedA.isIdentity).toBe(false);
    expect(keptB.deletedAt).toBeNull();
    expect(keptB.isIdentity).toBe(true);

    // Same-batch collision: two tombstoned rows with the same deletedAt both carry isIdentity: true.
    // Reviving their shared parent keeps one as identity (lowest id) and demotes the other.
    const sameDeletedAt = new Date('2026-08-01T00:00:00.000Z');
    await db.integration.update({
      where: { id: integration.id },
      data: { deletedAt: sameDeletedAt },
    });
    await db.withDeleted(() =>
      db.projectIntegrationResource.update({
        where: { id: linkA.id },
        data: { isIdentity: true },
      }),
    );

    await revive(db.integration, { id: integration.id });

    const afterBatch = await db.projectIntegrationResource.findMany({
      where: { projectIntegrationId: projectIntegration.id },
      orderBy: { id: 'asc' },
    });
    expect(afterBatch).toHaveLength(2);
    expect(afterBatch.map((row) => row.isIdentity)).toEqual([true, false]);
  });

  it('refuses ProjectIntegrationResource writes with select/omit or under a tombstoned parent when projectIntegrationId is null', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
    });
    const { entity: project } = await createProject({ ownerModel: 'User' }, { user });
    const { entity: resource } = await createIntegrationResource({}, { integration });
    const { entity: link } = await createProjectIntegrationResource(
      {},
      { project, integrationResource: resource },
    );

    await expect(
      db.projectIntegrationResource.update({
        where: { id: link.id },
        data: { isIdentity: false },
        select: { id: true },
      }),
    ).rejects.toThrow('may not pass select or omit');

    await db.project.update({ where: { id: project.id }, data: { deletedAt: new Date() } });
    await expect(
      db.withDeleted(() =>
        db.projectIntegrationResource.update({
          where: { id: link.id },
          data: { deletedAt: null },
        }),
      ),
    ).rejects.toThrow(`Project ${project.id} not found`);
  });
});
