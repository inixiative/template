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
import { isEqual, pick, uniq } from 'lodash-es';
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

export type SocketAccessFields<M extends keyof ModelTypeMap = keyof ModelTypeMap> = {
  userIdField?: keyof ModelTypeMap[M] & string;
  fields: (keyof ModelTypeMap[M])[] | 'all';
};

export type SocketAccessFieldsByModel = {
  [M in keyof ModelTypeMap]?: SocketAccessFields<M>;
};

export const socketAccessFieldsByModel: SocketAccessFieldsByModel = {
  User: {
    userIdField: 'id',
    fields: [
      'deletedAt',
      'jwtVersion',
      'platformRole',
      'email',
      'emailVerified',
      'twoFactorEnabled',
    ],
  },
  Organization: { fields: ['deletedAt'] },
  Space: { fields: ['deletedAt', 'organizationId'] },
  Token: {
    userIdField: 'userId',
    fields: [
      'deletedAt',
      'keyHash',
      'isActive',
      'expiresAt',
      'role',
      'full',
      'ownerModel',
      'userId',
      'spaceId',
      'organizationId',
      'integrationId',
    ],
  },
  Integration: {
    userIdField: 'userId',
    fields: ['deletedAt', 'role', 'full', 'ownerModel', 'userId', 'spaceId', 'organizationId'],
  },
  OrganizationUser: {
    userIdField: 'userId',
    fields: ['deletedAt', 'userId', 'organizationId', 'role'],
  },
  SpaceUser: {
    userIdField: 'userId',
    fields: ['deletedAt', 'userId', 'organizationId', 'spaceId', 'role'],
  },
  Entitlement: { userIdField: 'targetUserId', fields: 'all' },
  ArtifactPermission: { userIdField: 'granteeUserId', fields: 'all' },
};

const affectedUserId = (userIdField: string | undefined, row: HookRow): string | null => {
  const id = userIdField && row[userIdField];
  return typeof id === 'string' ? id : null;
};

const collectSocketAccessChange = async (options: HookOptions) => {
  const accessFields = socketAccessFieldsByModel[options.model as keyof ModelTypeMap];
  const isDelete = isDeleteAction(options.action);
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    if (
      (isBindableOwnerModel(options.model) &&
        isTenantPermissionRulesChange(options.action, { previous, result })) ||
      (hasPermissionRules(options.model) &&
        isRowPermissionRulesChange(options.action, { previous, result }))
    ) {
      db.onCommitCollect('socketAccessChange', null, publishSocketAccessChange);
      continue;
    }
    if (!accessFields) continue;
    const { fields, userIdField } = accessFields;
    if (!isDelete && fields !== 'all') {
      if (!previous) continue;
      if (result && isEqual(pick(previous, fields), pick(result, fields))) continue;
    }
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
      ...Object.keys(socketAccessFieldsByModel),
      ...BINDABLE_OWNER_MODELS,
      ...PERMISSION_RULES_MODELS,
    ]),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    collectSocketAccessChange,
  );
