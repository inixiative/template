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
import { isEqual, uniq } from 'lodash-es';
import {
  ALL_MUTATION_ACTIONS,
  CREATE_ACTIONS,
  changedPairs,
  type HookRow,
  isDeleteAction,
} from '#/hooks/shared/hookRows';
import { publishSocketAccessChange } from '#/ws/pubsub';

// The column naming the user a row gives access to; a row that names none re-checks every socket.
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

const affectedUserId = (userIdField: string | null, row: HookRow): string | null => {
  const id = userIdField && row[userIdField];
  return typeof id === 'string' ? id : null;
};

const storedRulesOf = (row?: HookRow) =>
  !row || row.deletedAt ? null : (row.tenantPermissionRules ?? row.permissionRules ?? null);

const collectSocketAccessChange = async (options: HookOptions) => {
  // Access is additive, so a created row never takes any away from an open subscription.
  if (CREATE_ACTIONS.includes(options.action)) return;
  const userIdField = affectedUserIdFieldByModel[options.model as keyof ModelTypeMap];
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    if (options.action === DbAction.upsert && !previous) continue;
    const rulesAfter = isDeleteAction(options.action) ? null : storedRulesOf(result);
    if (!isEqual(storedRulesOf(previous), rulesAfter)) {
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

export const registerSocketAccessChangeHook = () =>
  registerDbHook(
    'socketAccessChange',
    uniq([...Object.keys(affectedUserIdFieldByModel), ...PERMISSION_RULES_MODELS]),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    collectSocketAccessChange,
  );
