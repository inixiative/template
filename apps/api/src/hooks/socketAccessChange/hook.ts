/**
 * @atlas
 * @kind hook
 * @partOf primitive:websockets
 * @uses infrastructure:prisma, infrastructure:redis
 */
import {
  DbAction,
  db,
  type HookOptions,
  HookTiming,
  type ModelTypeMap,
  PERMISSION_RULES_MODELS,
  registerDbHook,
} from '@template/db';
import { isEqualValue } from '@template/shared/utils/isEqualValue';
import { uniq } from 'es-toolkit';
import {
  changedPairs,
  type HookRow,
  isDeleteAction,
  UPDATE_AND_UPSERT_ACTIONS,
} from '#/hooks/shared/hookRows';
import { publishSocketAccessChange } from '#/ws/pubsub';

// The column naming the user a row gives access to; a row that names none re-authorizes every socket.
const affectedUserIdFieldByModel: {
  [M in keyof ModelTypeMap]?: (keyof ModelTypeMap[M] & string) | null;
} = {
  User: 'id',
  Organization: null,
  Space: null,
  Token: 'userId',
  Integration: 'userId',
  OrganizationUser: 'userId',
  SpaceUser: 'userId',
  Entitlement: 'targetUserId',
  ArtifactPermission: 'granteeUserId',
};

const NO_RULES = [null, null];

const affectedUserId = (userIdField: string | null, row: HookRow): string | null => {
  const id = userIdField && row[userIdField];
  return typeof id === 'string' ? id : null;
};

const storedRulesOf = (row?: HookRow) =>
  row && !row.deletedAt
    ? [row.tenantPermissionRules ?? null, row.permissionRules ?? null]
    : NO_RULES;

const collectSocketAccessChange = async (options: HookOptions) => {
  const userIdField = affectedUserIdFieldByModel[options.model as keyof ModelTypeMap];
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    if (options.action === DbAction.upsert && !previous) continue;
    const rulesAfter = isDeleteAction(options.action) ? NO_RULES : storedRulesOf(result);
    if (!isEqualValue(storedRulesOf(previous), rulesAfter)) {
      db.onCommitCollect('socketAccessChange', null, publishSocketAccessChange);
      continue;
    }
    if (userIdField === undefined) continue;
    for (const row of [previous, result]) {
      if (row)
        db.onCommitCollect(
          'socketAccessChange',
          affectedUserId(userIdField, row),
          publishSocketAccessChange,
        );
    }
  }
};

// No creates: access is additive, so a new row never takes any away from an open subscription.
export const registerSocketAccessChangeHook = () =>
  registerDbHook(
    'socketAccessChange',
    uniq([...Object.keys(affectedUserIdFieldByModel), ...PERMISSION_RULES_MODELS]),
    HookTiming.after,
    [...UPDATE_AND_UPSERT_ACTIONS, DbAction.delete, DbAction.deleteMany],
    collectSocketAccessChange,
  );
