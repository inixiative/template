/**
 * @atlas
 * @kind service
 * @partOf feature:auth
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';

export const deleteUnverifiedPassword = async (userId: string): Promise<void> => {
  await db.account.deleteMany({
    where: { userId, providerId: 'credential', user: { emailVerified: false } },
  });
};
