import { afterEach, describe, expect, it } from 'bun:test';
import { db, revive } from '@template/db';
import {
  ArtifactKind,
  ArtifactOwnerModel,
  ContactOwnerModel,
  InquiryResourceModel,
  InquiryStatus,
} from '@template/db/generated/client/enums';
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

  it('a revive written as a set operation restores the subtree too', async () => {
    const { org, space, contact } = await createOrganizationWithSpaceAndContact();

    await tombstoneOrg(org.id);
    await db.organization.updateManyAndReturn({
      where: { id: org.id, deletedAt: { not: null } },
      data: { deletedAt: { set: null } },
    });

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

    await db.organization.update({ where: { id: sender.id }, data: { deletedAt: new Date() } });

    const read = (id: string) =>
      db.withDeleted(() => db.inquiry.findUniqueOrThrow({ where: { id } }));
    expect(await read(open.id)).toMatchObject({
      status: InquiryStatus.canceled,
      expiresAt: null,
      deletedAt: null,
    });
    expect(await read(decided.id)).toMatchObject({ status: InquiryStatus.denied, deletedAt: null });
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

  it('Integration revive restores ProjectIntegration and ProjectIntegrationResource when Project is not-deleted, and leaves them tombstoned when Project is deleted', async () => {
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
      {},
      { project, integrationResource: resource },
    );

    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: new Date() } });
    await revive(db.integration, { id: integration.id });

    expect(
      (await db.projectIntegration.findUniqueOrThrow({ where: { id: projectIntegration.id } }))
        .deletedAt,
    ).toBeNull();
    expect(
      (await db.projectIntegrationResource.findUniqueOrThrow({ where: { id: link.id } })).deletedAt,
    ).toBeNull();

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

  it('refuses hooked writes that narrow returned columns with select or omit', async () => {
    const { entity: organization } = await createOrganization();
    await expect(
      db.organization.update({
        where: { id: organization.id },
        data: { name: 'renamed' },
        select: { id: true },
      }),
    ).rejects.toThrow('may not pass select or omit');
  });
});
