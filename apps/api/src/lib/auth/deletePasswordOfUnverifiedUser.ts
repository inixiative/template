/**
 * @atlas
 * @kind service
 * @partOf feature:auth
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';

export const deletePasswordOfUnverifiedUser = async (userId: string): Promise<void> => {
  await db.account.deleteMany({
    where: { userId, providerId: 'credential', user: { emailVerified: false } },
  });
};
