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
import { pick } from 'lodash-es';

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

  it('withDeleted, or an explicit deletedAt on the level, returns the row under an optional to-one', async () => {
    const { log, contact } = await logToTombstonedContact();

    const inside = await db.withDeleted(() =>
      db.communicationLog.findUnique({
        where: { id: log.id },
        include: { recipientContact: true },
      }),
    );
    const optedOut = await db.communicationLog.findUnique({
      where: { id: log.id },
      include: { recipientContact: { where: { deletedAt: undefined } } },
    });

    expect(inside?.recipientContact?.id).toBe(contact.id);
    expect(optedOut?.recipientContact?.id).toBe(contact.id);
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

  it('an explicit deletedAt in a where opts that level out — root and include', async () => {
    const { user, deletedContact } = await userWithOneNotDeletedOneDeletedContact();

    const deleted = await db.contact.findMany({
      where: { userId: user.id, deletedAt: { not: null } },
    });
    expect(deleted.map((c) => c.id)).toEqual([deletedContact.id]);

    const loaded = await db.user.findUnique({
      where: { id: user.id },
      include: { contacts: { where: { deletedAt: { not: null } } } },
    });
    expect(loaded?.contacts.map((c) => c.id)).toEqual([deletedContact.id]);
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
