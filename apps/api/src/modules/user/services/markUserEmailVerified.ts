/**
 * @atlas
 * @kind service
 * @partOf feature:users, feature:auth
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db } from '@template/db';
import { emitAppEvent } from '#/appEvents/emit';

export const markUserEmailVerified = async (userId: string): Promise<void> => {
  await db.txn(async () => {
    await db.user.update({ where: { id: userId }, data: { emailVerified: true } });
    await emitAppEvent('user.emailVerified', { userId });
  });
};
