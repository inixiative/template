/**
 * @atlas
 * @kind service
 * @partOf feature:auth
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';

export const fetchUserHasLogin = async (userId: string): Promise<boolean> =>
  (await db.account.count({ where: { userId } })) > 0;
