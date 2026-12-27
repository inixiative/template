/**
 * @atlas
 * @kind service
 * @partOf feature:users
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import { normalizeEmail } from '@template/shared/utils';
import { emitAppEvent } from '#/appEvents/emit';

type GuestParams = {
  email: string;
  name?: string;
};

export const findUserOrCreateGuest = async ({ email, name }: GuestParams): Promise<User> => {
  const normalized = normalizeEmail(email);

  const existing = await db.user.findUnique({ where: { email: normalized } });
  if (existing) return existing;

  return db.txn(async () => {
    const guest = await db.user.create({
      data: { email: normalized, name, emailVerified: false },
    });

    await emitAppEvent('user.created', { userId: guest.id, isGuest: true });

    return guest;
  });
};
