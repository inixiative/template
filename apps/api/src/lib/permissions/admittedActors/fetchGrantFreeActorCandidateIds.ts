/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type Condition, executePrismaPlan, toPrisma } from '@inixiative/json-rules';
import { db, type Prisma } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { ActorModel } from '@template/permissions';
import { specializeActorCondition } from '@template/permissions/rebac/specializeActorCondition';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/activeUnexpiredTokenWhere';
import {
  type ActorCandidateIds,
  emptyActorCandidateIds,
} from '#/lib/permissions/admittedActors/actorCandidateIds';

const fetchActorConditionWhere = async (
  actorModel: ActorModel,
  condition: Condition,
): Promise<Record<string, unknown>> => {
  const plan = toPrisma(condition, { map: prismaMap, model: actorModel });
  return executePrismaPlan(plan, db as unknown as Record<string, object>);
};

export const fetchGrantFreeActorCandidateIds = async (
  grantFreeCondition: Condition,
  {
    includeUsers,
    includeTokens,
    now,
  }: {
    includeUsers: boolean;
    includeTokens: boolean;
    now: Date;
  },
): Promise<ActorCandidateIds> => {
  const candidateIds = emptyActorCandidateIds();
  if (grantFreeCondition === false) return candidateIds;

  const userCondition = includeUsers
    ? specializeActorCondition(grantFreeCondition, ActorModel.User)
    : false;
  const tokenCondition = includeTokens
    ? specializeActorCondition(grantFreeCondition, ActorModel.Token)
    : false;

  const [users, tokens] = await Promise.all([
    userCondition !== false
      ? (async () => {
          const where = (await fetchActorConditionWhere(
            ActorModel.User,
            userCondition,
          )) as Prisma.UserWhereInput;
          return db.user.findMany({ where, select: { id: true } });
        })()
      : Promise.resolve([]),
    tokenCondition !== false
      ? (async () => {
          const where = (await fetchActorConditionWhere(
            ActorModel.Token,
            tokenCondition,
          )) as Prisma.TokenWhereInput;
          return db.token.findMany({
            where: { AND: [activeUnexpiredTokenWhere(now), where] },
            select: { id: true },
          });
        })()
      : Promise.resolve([]),
  ]);

  for (const row of users) candidateIds.userIds.add(row.id);
  for (const row of tokens) candidateIds.tokenIds.add(row.id);
  return candidateIds;
};
