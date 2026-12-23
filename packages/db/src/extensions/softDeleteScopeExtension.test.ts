/**
 * @atlas
 * @kind test
 * @partOf infrastructure:prisma
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db/client';
import { ContactOwnerModel } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import {
  cleanupTouchedTables,
  createCommunicationLog,
  createContact,
  createOrganizationUser,
  createSession,
  createUser,
} from '@template/db/test';
import { pick } from 'es-toolkit';

const tombstone = (model: 'user' | 'organization' | 'contact' | 'organizationUser', id: string) =>
  db.delegate(model).update({ where: { id }, data: { deletedAt: new Date() } });

describe('softDeleteScope extension', () => {
  beforeEach(() => {});

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('hides a soft-deleted row from an ordinary read with no hand-scoping', async () => {
    const { entity: user } = await createUser();
    await tombstone('user', user.id);

    expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await db.user.findMany({ where: { id: user.id } })).toHaveLength(0);
  });

  it('keeps a request actor scoped — only the bypass flag unscopes, never who the caller is', async () => {
    const { entity: admin } = await createUser({ platformRole: 'superadmin' });
    const { entity: user } = await createUser();
    await tombstone('user', user.id);

    const found = await auditActorContext.scope({ ...nullAuditActor, actorUserId: admin.id }, () =>
      db.user.findUnique({ where: { id: user.id } }),
    );
    expect(found).toBeNull();
  });

  it('copying the actor cannot carry deleted-row visibility out of its scope', async () => {
    const { entity: user } = await createUser();
    await tombstone('user', user.id);
    const actor = { ...nullAuditActor, actorUserId: user.id };
    const find = () => db.user.findUnique({ where: { id: user.id } });
    const captured = await auditActorContext.scope(actor, () =>
      db.withDeleted(() => auditActorContext.currentActor()),
    );
    expect(captured?.actorUserId).toBe(user.id);
    expect(await auditActorContext.scope(captured ?? nullAuditActor, find)).toBeNull();
    expect((await db.withDeleted(() => auditActorContext.scope(actor, find)))?.id).toBe(user.id);
  });

  it('withDeleted returns soft-deleted rows inside the scope and hides them outside', async () => {
    const { entity: user } = await createUser();
    await tombstone('user', user.id);

    const inside = await db.withDeleted(() => db.user.findUnique({ where: { id: user.id } }));
    expect(inside?.id).toBe(user.id);
    expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
  });

  it('withoutDeleted restores the not-deleted scope inside withDeleted', async () => {
    const { entity: user } = await createUser();
    await tombstone('user', user.id);

    const [unscoped, rescoped] = await db.withDeleted(async () => [
      await db.user.findUnique({ where: { id: user.id } }),
      await db.withoutDeleted(() => db.user.findUnique({ where: { id: user.id } })),
    ]);
    expect(unscoped?.id).toBe(user.id);
    expect(rescoped).toBeNull();
  });

  it('hides a tombstoned membership on the permission read path (root and include tree)', async () => {
    const { entity: orgUser } = await createOrganizationUser();
    await tombstone('organizationUser', orgUser.id);

    expect(await db.organizationUser.findMany({ where: { userId: orgUser.userId } })).toHaveLength(
      0,
    );

    const loaded = await db.user.findUnique({
      where: { id: orgUser.userId },
      include: { organizationUsers: { where: { organization: { deletedAt: null } } } },
    });
    expect(loaded?.organizationUsers).toHaveLength(0);
  });

  it('scopes bare include trees automatically', async () => {
    const { entity: user } = await createUser();
    const { entity: notDeletedContact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    const { entity: deletedContact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    await tombstone('contact', deletedContact.id);

    const loaded = await db.user.findUnique({
      where: { id: user.id },
      include: { contacts: true },
    });
    const ids = loaded?.contacts.map((c) => c.id) ?? [];
    expect(ids).toContain(notDeletedContact.id);
    expect(ids).not.toContain(deletedContact.id);
  });

  const logToTombstonedContact = async () => {
    const { entity: user } = await createUser();
    const { entity: contact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    const { entity: log } = await createCommunicationLog({
      senderModel: 'platform',
      recipientContactId: contact.id,
    });
    await tombstone('contact', contact.id);
    return { log, contact };
  };

  it('scopes includes on writes without a root where, keeping the deleted recipient key', async () => {
    const { log, contact } = await logToTombstonedContact();
    const [retry] = await db.communicationLog.createManyAndReturn({
      data: [
        {
          ...pick(log, ['channel', 'address', 'senderModel', 'recipientContactId', 'sendKey']),
          idempotencyKey: `${log.idempotencyKey}-retry`,
        },
      ],
      include: { recipientContact: true },
    });
    expect(retry?.recipientContactId).toBe(contact.id);
    expect(retry?.recipientContact).toBeNull();
  });

  it('reads a soft-deleted row under an optional to-one include as null', async () => {
    const { log } = await logToTombstonedContact();

    const loaded = await db.communicationLog.findUnique({
      where: { id: log.id },
      include: { recipientContact: true },
    });

    expect(loaded?.recipientContactId).not.toBeNull();
    expect(loaded?.recipientContact).toBeNull();
  });

  it('only withDeleted exposes a deleted optional to-one', async () => {
    const { log, contact } = await logToTombstonedContact();

    const inside = await db.withDeleted(() =>
      db.communicationLog.findUnique({
        where: { id: log.id },
        include: { recipientContact: true },
      }),
    );
    const ordinary = await db.communicationLog.findUnique({
      where: { id: log.id },
      include: { recipientContact: { where: { deletedAt: undefined } } },
    });

    expect(inside?.recipientContact?.id).toBe(contact.id);
    expect(ordinary?.recipientContact).toBeNull();
  });

  const userWithOneNotDeletedOneDeletedContact = async () => {
    const { entity: user } = await createUser();
    const { entity: notDeletedContact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    const { entity: deletedContact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    await tombstone('contact', deletedContact.id);
    return { user, notDeletedContact, deletedContact };
  };

  it('scopes nested select trees', async () => {
    const { user, notDeletedContact } = await userWithOneNotDeletedOneDeletedContact();

    const loaded = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, contacts: { select: { id: true } } },
    });
    expect(loaded?.contacts.map((c) => c.id)).toEqual([notDeletedContact.id]);
  });

  it('counts only not-deleted rows in a _count select', async () => {
    const { user } = await userWithOneNotDeletedOneDeletedContact();

    const loaded = await db.user.findUnique({
      where: { id: user.id },
      select: { _count: { select: { contacts: true } } },
    });
    expect(loaded?._count.contacts).toBe(1);
  });

  it('scopes relation filters — a tombstoned child does not satisfy `some`', async () => {
    const { entity: onlyDeleted } = await createUser();
    const { entity: deletedContact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user: onlyDeleted },
    );
    await tombstone('contact', deletedContact.id);
    const { user: hasNotDeleted } = await userWithOneNotDeletedOneDeletedContact();

    const rows = await db.user.findMany({
      where: { id: { in: [onlyDeleted.id, hasNotDeleted.id] }, contacts: { some: {} } },
    });
    expect(rows.map((r) => r.id)).toEqual([hasNotDeleted.id]);
  });

  it('scopes count and groupBy (the lens count-plan position)', async () => {
    const { user } = await userWithOneNotDeletedOneDeletedContact();

    expect(await db.contact.count({ where: { userId: user.id } })).toBe(1);

    const groups = await db.contact.groupBy({
      by: ['userId'],
      where: { userId: user.id },
      _count: { _all: true },
    });
    expect(groups.map((g) => g._count._all)).toEqual([1]);
  });

  it('keeps deleted rows out of roots, includes and counts even with a deleted-only filter', async () => {
    const { user, deletedContact } = await userWithOneNotDeletedOneDeletedContact();
    const where = { deletedAt: { not: null } };
    const find = () => db.contact.findMany({ where: { userId: user.id, ...where } });
    const load = () =>
      db.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { contacts: { where }, _count: { select: { contacts: { where } } } },
      });
    expect(await find()).toEqual([]);
    expect(await load()).toMatchObject({ contacts: [], _count: { contacts: 0 } });
    expect((await db.withDeleted(find)).map((row) => row.id)).toEqual([deletedContact.id]);
    expect(await db.withDeleted(load)).toMatchObject({
      contacts: [{ id: deletedContact.id }],
      _count: { contacts: 1 },
    });
  });

  it('keeps unique reads scoped through empty filters, OR, and nested withoutDeleted', async () => {
    const { entity: user } = await createUser();
    const id = user.id;
    await tombstone('user', id);
    for (const where of [
      { id, deletedAt: undefined },
      { id, deletedAt: {} },
      { id, OR: [{ deletedAt: null }, { id }] },
    ]) {
      const find = () => db.user.findUnique({ where });
      expect(await find()).toBeNull();
      await db.withDeleted(async () => {
        expect((await find())?.id).toBe(id);
        expect(await db.withoutDeleted(find)).toBeNull();
      });
    }
  });

  it('keeps the unique selector and every predicate on an update', async () => {
    const { entity: user } = await createUser();
    const id = user.id;
    const where = { id, deletedAt: { not: null }, AND: { id } };
    const update = () => db.user.update({ where, data: { name: 'changed' } });
    await expect(update()).rejects.toMatchObject({ code: 'P2025' });
    await tombstone('user', id);
    await expect(update()).rejects.toMatchObject({ code: 'P2025' });
    expect((await db.withDeleted(update)).name).toBe('changed');
  });

  it('leaves a model without a deletedAt column untouched', async () => {
    const { entity: user } = await createUser();
    const { entity: session } = await createSession({}, { user });

    const found = await db.session.findUnique({ where: { id: session.id } });
    expect(found?.id).toBe(session.id);
  });

  it('fails closed on writes to a dead row and lets withDeleted through', async () => {
    const { entity: user } = await createUser();
    await tombstone('user', user.id);

    await expect(
      (async () => db.user.update({ where: { id: user.id }, data: { name: 'blocked' } }))(),
    ).rejects.toThrow();

    const updated = await db.withDeleted(() =>
      db.user.update({ where: { id: user.id }, data: { name: 'allowed' } }),
    );
    expect(updated.name).toBe('allowed');
  });
});
