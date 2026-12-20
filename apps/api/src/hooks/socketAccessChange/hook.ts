/**
 * @atlas
 * @kind hook
 * @partOf primitive:websockets
 * @uses infrastructure:prisma, infrastructure:redis
 */
import {
  BINDABLE_OWNER_MODELS,
  db,
  type HookOptions,
  HookTiming,
  hasPermissionRules,
  isBindableOwnerModel,
  type ModelTypeMap,
  PERMISSION_RULES_MODELS,
  registerDbHook,
} from '@template/db';
import { uniq } from 'lodash-es';
import {
  ALL_MUTATION_ACTIONS,
  changedPairs,
  type HookRow,
  isDeleteAction,
} from '#/hooks/shared/hookRows';
import {
  isRowPermissionRulesChange,
  isTenantPermissionRulesChange,
} from '#/hooks/shared/permissionRulesChange';
import { publishSocketAccessChange } from '#/ws/pubsub';

// The user a row's access reaches; `null` when it reaches a whole tenant.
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

const collectSocketAccessChange = async (options: HookOptions) => {
  const userIdField = affectedUserIdFieldByModel[options.model as keyof ModelTypeMap];
  const isDelete = isDeleteAction(options.action);
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    // Access is additive, so a created row never takes any away from an open subscription.
    if (!previous && !isDelete) continue;
    const isRulesChange =
      (isBindableOwnerModel(options.model) &&
        isTenantPermissionRulesChange(options.action, { previous, result })) ||
      (hasPermissionRules(options.model) &&
        isRowPermissionRulesChange(options.action, { previous, result }));
    if (isRulesChange) {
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
    uniq([
      ...Object.keys(affectedUserIdFieldByModel),
      ...BINDABLE_OWNER_MODELS,
      ...PERMISSION_RULES_MODELS,
    ]),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    collectSocketAccessChange,
  );
