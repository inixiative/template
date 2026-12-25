/**
 * @atlas
 * @kind hook
 * @partOf feature:tenancy
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import { EntitlementTargetModel } from '@template/db/generated/client/enums';
import { chunk, compact, uniq } from 'es-toolkit';
import { emitAppEvents } from '#/appEvents';
import {
  changedPairs,
  HOOK_FETCH_CHUNK_SIZE,
  type HookRow,
  UPDATE_AND_UPSERT_ACTIONS,
  WRITE_ACTIONS,
} from '#/hooks/shared/hookRows';

type MemberListChange = { organizationId?: string; userId?: string };

const emitMembersChanged = async (changes: MemberListChange[]) => {
  const userIds = uniq(compact(changes.map(({ userId }) => userId)));
  const memberships: MemberListChange[] = [];
  for (const ids of chunk(userIds, HOOK_FETCH_CHUNK_SIZE)) {
    memberships.push(
      ...(await db.withoutDeleted(() =>
        db.organizationUser.findMany({
          where: { userId: { in: ids } },
          select: { organizationId: true },
        }),
      )),
    );
  }
  const organizationIds = [...changes, ...memberships].map(({ organizationId }) => organizationId);
  await emitAppEvents(
    uniq(compact(organizationIds)).map((organizationId) => ({
      name: 'organization.membersChanged',
      data: { organizationId },
    })),
  );
};

const collectChange = (change: MemberListChange) =>
  db.onCommitCollect('organizationMemberList', change, emitMembersChanged);

const changedRows = (options: HookOptions): HookRow[] =>
  changedPairs(options, { skipNoOp: true }).flatMap(({ result }) => (result ? [result] : []));

const collectChangedMembers = async (options: HookOptions) => {
  for (const row of changedRows(options))
    collectChange({ organizationId: row.organizationId as string });
};

const collectChangedMemberEntitlements = async (options: HookOptions) => {
  for (const row of changedRows(options)) {
    if (row.targetModel !== EntitlementTargetModel.OrganizationUser) continue;
    collectChange({ organizationId: row.targetOrganizationId as string });
  }
};

const collectChangedUsers = async (options: HookOptions) => {
  for (const row of changedRows(options)) collectChange({ userId: row.id as string });
};

export const registerOrganizationMemberListHook = () => {
  registerDbHook(
    'organizationMemberList:member',
    'OrganizationUser',
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedMembers,
  );
  registerDbHook(
    'organizationMemberList:entitlement',
    'Entitlement',
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedMemberEntitlements,
  );
  registerDbHook(
    'organizationMemberList:user',
    'User',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    collectChangedUsers,
  );
};
