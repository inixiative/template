/**
 * @atlas
 * @kind service
 * @partOf feature:users
 * @uses infrastructure:prisma, primitive:shared, feature:contact
 */
import { Prisma } from '@template/db';
import type { ContactType } from '@template/db/generated/client/enums';
import { ContactRegistry } from '@template/shared/contact';
import type { Context } from 'hono';
import { emitAppEvent } from '#/appEvents/emit';
import { clearPendingTotpSetup } from '#/lib/twoFactor/pendingTotpSetup';
import { clearPendingWebAuthnChallenges } from '#/lib/twoFactor/pendingWebAuthnChallenge';
import { rotateUserJwts } from '#/modules/user/services/rotateUserJwts';
import type { AppEnv } from '#/types/appEnv';

export const redactUser = async (c: Context<AppEnv>, userId: string) => {
  const db = c.get('db');
  const now = new Date();

  // Single-member containers → soft-delete (no orphan org/space left over).
  const singleMemberOrgs = await db.organization.findMany({
    where: { organizationUsers: { every: { userId } } },
    select: { id: true },
  });
  if (singleMemberOrgs.length) {
    const organizations = await db.organization.updateManyAndReturn({
      where: { id: { in: singleMemberOrgs.map((o) => o.id) } },
      data: { deletedAt: now },
    });
    for (const organization of organizations)
      await emitAppEvent('organization.deleted', { organization });
  }

  const singleMemberSpaces = await db.space.findMany({
    where: { spaceUsers: { every: { userId } } },
    select: { id: true },
  });
  if (singleMemberSpaces.length) {
    const spaces = await db.space.updateManyAndReturn({
      where: { id: { in: singleMemberSpaces.map((s) => s.id) } },
      data: { deletedAt: now },
    });
    for (const space of spaces) await emitAppEvent('space.deleted', { space });
  }

  await db.withoutDeleted(async () => {
    // Tokens keep their audit trail: tombstoned, never revived.
    await db.token.updateManyAndReturn({
      where: { userId },
      data: { deletedAt: now },
    });

    const twoFactor = await db.twoFactor.findFirst({
      where: { userId },
      select: { id: true },
    });
    if (twoFactor) {
      await db.twoFactor.update({
        where: { id: twoFactor.id },
        data: {
          encryptedTotpSecret: null,
          encryptedTotpSecretMetadata: Prisma.DbNull,
          encryptedTotpSecretKeyVersion: null,
          totpVerifiedAt: null,
          backupCodeHashes: [],
          backupCodesGeneratedAt: null,
          deletedAt: now,
        },
      });
    }
    await db.passkey.updateManyAndReturn({
      where: { userId },
      data: { name: '[DELETED]', deletedAt: now },
    });
    await Promise.all([clearPendingTotpSetup(userId), clearPendingWebAuthnChallenges(userId)]);

    await db.withDeleted(() =>
      db.billingAccount.updateManyAndReturn({
        where: { userId },
        data: {
          name: '[DELETED]',
          billingEmail: `deleted-${userId}@deleted.null`,
          paymentMethodType: null,
          paymentMethodBrand: null,
          paymentMethodLast4: null,
          paymentMethodExpMonth: null,
          paymentMethodExpYear: null,
        },
      }),
    );

    // Members, attachments — soft delete. (AuthProvider is org-scoped.)
    await db.organizationUser.updateManyAndReturn({
      where: { userId },
      data: { deletedAt: now },
    });
    await db.spaceUser.updateManyAndReturn({
      where: { userId },
      data: { deletedAt: now },
    });
    await db.tagAttachment.updateManyAndReturn({
      where: { resourceUserId: userId },
      data: { deletedAt: now },
    });

    // Contacts: per-type redact via the registry, then soft-delete.
    const contacts = await db.contact.findMany({
      where: { userId },
      select: { id: true, type: true, value: true },
    });
    for (const c of contacts) {
      const def = ContactRegistry[c.type as ContactType];
      const scrubbed = def.redact(c.id, c.value as never);
      await db.contact.update({
        where: { id: c.id },
        data: { value: scrubbed as Prisma.InputJsonValue, deletedAt: now },
      });
    }
  });

  // Ephemeral auth state — hard delete (including any already soft-deleted Account credentials).
  await db.withDeleted(() => db.account.deleteMany({ where: { userId } }));
  await db.webhookSubscription.deleteMany({ where: { userId, ownerModel: 'User' } });

  await rotateUserJwts(userId);
  await db.user.update({
    where: { id: userId },
    data: {
      email: `deleted-${userId}@deleted.null`,
      emailVerified: false,
      twoFactorEnabled: false,
      name: '[DELETED]',
      displayName: '[DELETED]',
      image: null,
      deletedAt: now,
    },
  });
  await emitAppEvent('user.redacted', { userId });
};
