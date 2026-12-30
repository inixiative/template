/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Context } from 'hono';
import { paginate } from '#/lib/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { COMMUNICATION_LOG_READ_SELECT } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';
import type { AppEnv } from '#/types/appEnv';

export const fetchCommunicationLogsAtSender = (c: Context<AppEnv>) =>
  paginate(c, db.communicationLog, {
    where: submodelOwnerWhere(c),
    select: COMMUNICATION_LOG_READ_SELECT,
    defaultOrderBy: [{ createdAt: 'desc' }],
  });
