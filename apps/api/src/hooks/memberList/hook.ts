/**
 * @atlas
 * @kind hook
 * @partOf feature:tenancy
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import type { OrganizationUser, SpaceUser } from '@template/db/generated/client/client';
import { EntitlementTargetModel } from '@template/db/generated/client/enums';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { compact } from 'es-toolkit';
import { emitAppEvents } from '#/appEvents';
import {
  changedPairs,
  fetchRowsById,
  type HookRow,
  UPDATE_AND_UPSERT_ACTIONS,
  WRITE_ACTIONS,
} from '#/hooks/shared/hookRows';

type MemberListChange = { organizationId?: string; spaceId?: string; userId?: string };

type UserMemberships = {
  id: string;
  organizationUsers: OrganizationUser[];
  spaceUsers: SpaceUser[];
};

const emitMembersChanged = async (changes: MemberListChange[]) => {
  const userIds = compact(uniqMap(changes, ({ userId }) => userId));
  const users = Object.values(
    await fetchRowsById<UserMemberships>('User', userIds, {
      id: true,
      organizationUsers: true,
      spaceUsers: true,
    }),
  );
  const organizationIds = uniqMap(
    [...changes, ...users.flatMap(({ organizationUsers }) => organizationUsers)],
    ({ organizationId }) => organizationId,
  );
  const spaceIds = uniqMap(
    [...changes, ...users.flatMap(({ spaceUsers }) => spaceUsers)],
    ({ spaceId }) => spaceId,
  );
  await emitAppEvents([
    ...compact(organizationIds).map((organizationId) => ({
      name: 'organization.membersChanged' as const,
      data: { organizationId },
    })),
    ...compact(spaceIds).map((spaceId) => ({
      name: 'space.membersChanged' as const,
      data: { spaceId },
    })),
  ]);
};

const collectChange = (change: MemberListChange) =>
  db.onCommitCollect('memberList', change, emitMembersChanged);

const changedRows = (options: HookOptions): HookRow[] =>
  changedPairs(options, { skipNoOp: true }).flatMap(({ result }) => (result ? [result] : []));

const collectChangedOrganizationUsers = async (options: HookOptions) => {
  for (const row of changedRows(options))
    collectChange({ organizationId: row.organizationId as string });
};

const collectChangedSpaceUsers = async (options: HookOptions) => {
  for (const row of changedRows(options)) collectChange({ spaceId: row.spaceId as string });
};

const collectChangedMemberEntitlements = async (options: HookOptions) => {
  for (const row of changedRows(options)) {
    if (row.targetModel === EntitlementTargetModel.OrganizationUser)
      collectChange({ organizationId: row.targetOrganizationId as string });
    if (row.targetModel === EntitlementTargetModel.SpaceUser)
      collectChange({ spaceId: row.targetSpaceId as string });
  }
};

// why: a space's organization reaches its members' rows by ON UPDATE CASCADE, which no hook sees.
const collectTransferredSpaces = async (options: HookOptions) => {
  for (const { previous, result } of changedPairs(options))
    if (previous && result && previous.organizationId !== result.organizationId)
      collectChange({ spaceId: result.id });
};

const collectChangedUsers = async (options: HookOptions) => {
  for (const row of changedRows(options)) collectChange({ userId: row.id as string });
};

export const registerMemberListHook = () => {
  registerDbHook(
    'memberList:organizationUser',
    'OrganizationUser',
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedOrganizationUsers,
  );
  registerDbHook(
    'memberList:spaceUser',
    'SpaceUser',
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedSpaceUsers,
  );
  registerDbHook(
    'memberList:entitlement',
    'Entitlement',
    HookTiming.after,
    WRITE_ACTIONS,
    collectChangedMemberEntitlements,
  );
  registerDbHook(
    'memberList:space',
    'Space',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    collectTransferredSpaces,
  );
  registerDbHook(
    'memberList:user',
    'User',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    collectChangedUsers,
  );
};
