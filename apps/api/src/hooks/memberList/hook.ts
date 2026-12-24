/**
 * @atlas
 * @kind handler
 * @partOf feature:tenancy
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import { EntitlementTargetModel } from '@template/db/generated/client/enums';
import { chunk, uniq } from 'es-toolkit';
import { emitAppEvents } from '#/appEvents';
import {
  changedPairs,
  HOOK_FETCH_CHUNK_SIZE,
  type HookRow,
  UPDATE_AND_UPSERT_ACTIONS,
  WRITE_ACTIONS,
} from '#/hooks/shared/hookRows';

const emitMembersChanged = (organizationIds: string[]) =>
  emitAppEvents(
    uniq(organizationIds).map((organizationId) => ({
      name: 'organization.membersChanged',
      data: { organizationId },
    })),
  );

const changedRows = (options: HookOptions): HookRow[] =>
  changedPairs(options, { skipNoOp: true }).flatMap(({ previous, result }) =>
    [previous, result].filter((row) => row !== undefined),
  );

const collectChangedMembers = async (options: HookOptions) => {
  for (const row of changedRows(options)) {
    if (
      options.model === 'Entitlement' &&
      row.targetModel !== EntitlementTargetModel.OrganizationUser
    )
      continue;
    const organizationId = (row.targetOrganizationId ?? row.organizationId) as string;
    db.onCommitCollect('memberList', organizationId, emitMembersChanged);
  }
};

const collectOrganizationsOfChangedUsers = async (options: HookOptions) => {
  const userIds = uniq(changedRows(options).map((row) => row.id as string));
  for (const ids of chunk(userIds, HOOK_FETCH_CHUNK_SIZE)) {
    const memberships = await db.organizationUser.findMany({
      where: { userId: { in: ids } },
      select: { organizationId: true },
    });
    for (const { organizationId } of memberships)
      db.onCommitCollect('memberList', organizationId, emitMembersChanged);
  }
};

// A row of the member list is the user, their membership and its entitlements.
export const registerMemberListHook = () => {
  registerDbHook(
    'memberList:member',
    ['OrganizationUser', 'Entitlement'],
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedMembers,
  );
  registerDbHook(
    'memberList:user',
    'User',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    collectOrganizationsOfChangedUsers,
  );
};
