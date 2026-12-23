/**
 * @atlas
 * @kind hook
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import {
  DbAction,
  db,
  fetchEntitlementAnchors,
  type HookOptions,
  HookTiming,
  registerDbHook,
  toEntitlementCreateData,
} from '@template/db';
import type { Entitlement } from '@template/db/generated/client/client';
import {
  isMemberSelfGrant,
  type MemberResource,
  memberSelfGrant,
  toEntitlementEntry,
  toEntitlementInput,
} from '@template/permissions';
import { castArray } from '@template/shared/utils/castArray';
import { keyBy } from 'es-toolkit';
import { makeError } from '#/lib/errors';

type MemberModel = 'OrganizationUser' | 'SpaceUser';
type Member = Record<string, unknown> & { id: string; userId: string; deletedAt: Date | null };

const MEMBER_MODELS: readonly MemberModel[] = ['OrganizationUser', 'SpaceUser'];

const resourceOf: Record<MemberModel, MemberResource> = {
  OrganizationUser: 'db:OrganizationUser',
  SpaceUser: 'db:SpaceUser',
};

const isMemberModel = (model: string): model is MemberModel =>
  MEMBER_MODELS.includes(model as MemberModel);

const createdMembers = ({ action, result, previous }: HookOptions): Member[] =>
  action === DbAction.upsert && previous ? [] : (castArray(result ?? []) as Member[]);

// A member created tombstoned (a transferred space's dropped people) carries its self-grant
// tombstoned with it, so reviving the member revives the grant.
const writeSelfGrants = async (model: MemberModel, members: Member[]) => {
  if (!members.length) return;
  const grants = members.map((member) => ({
    member,
    input: toEntitlementInput(memberSelfGrant(resourceOf[model], member)),
  }));
  const anchors = await fetchEntitlementAnchors(grants.map(({ input }) => input));
  await db.entitlement.createManyAndReturn({
    data: grants.flatMap(({ member, input }) =>
      toEntitlementCreateData([input], { model, row: member }, anchors).map((row) => ({
        ...row,
        deletedAt: member.deletedAt,
      })),
    ),
  });
};

const tombstonedRows = ({ result, previous }: HookOptions): Entitlement[] => {
  const before = keyBy(castArray(previous ?? []) as Entitlement[], (item) => item.id);
  return (castArray(result ?? []) as Entitlement[]).filter(
    (row) => row.deletedAt != null && before[row.id]?.deletedAt == null,
  );
};

// The self-grant goes only with its member: the cascade from the member's own tombstone.
const assertSelfGrantsKept = async (rows: Entitlement[]) => {
  for (const model of MEMBER_MODELS) {
    const removed = rows.filter((row) => row.targetModel === model);
    if (!removed.length) continue;
    const members = (await db.withDeleted(() =>
      db.delegate(model).findMany({ where: { id: { in: removed.map((row) => row.targetId) } } }),
    )) as Member[];
    const notDeleted = keyBy(
      members.filter((member) => member.deletedAt == null),
      (item) => item.id,
    );
    const dropped = removed.find((row) => {
      const member = notDeleted[row.targetId];
      return member && isMemberSelfGrant(resourceOf[model], member)(toEntitlementEntry(row));
    });
    if (dropped) throw makeError({ status: 422, message: 'a member keeps its self-grant' });
  }
};

export const registerMemberSelfGrantHook = () => {
  registerDbHook(
    'memberSelfGrant',
    MEMBER_MODELS,
    HookTiming.after,
    [DbAction.create, DbAction.createManyAndReturn, DbAction.upsert],
    async (options) => {
      if (isMemberModel(options.model))
        await writeSelfGrants(options.model, createdMembers(options));
    },
  );

  registerDbHook(
    'memberSelfGrant:kept',
    'Entitlement',
    HookTiming.after,
    [DbAction.update, DbAction.updateManyAndReturn, DbAction.upsert],
    async (options) => {
      const rows = tombstonedRows(options);
      if (rows.length) await assertSelfGrantsKept(rows);
    },
  );
};
