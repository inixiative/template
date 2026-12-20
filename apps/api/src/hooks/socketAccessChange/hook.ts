/**
 * @atlas
 * @kind hook
 * @partOf primitive:websockets
 * @uses infrastructure:prisma, infrastructure:redis
 */
import { hasModelColumn } from '@inixiative/field-map';
import {
  db,
  type HookOptions,
  HookTiming,
  isBindableOwnerModel,
  type ModelTypeMap,
  modelNames,
  registerDbHook,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { isEqual, pick } from 'lodash-es';
import {
  ALL_MUTATION_ACTIONS,
  changedPairs,
  type HookRow,
  isDeleteAction,
} from '#/hooks/shared/hookRows';
import { isTenantPermissionRulesChange } from '#/hooks/shared/isTenantPermissionRulesChange';
import { publishSocketAccessChange } from '#/ws/pubsub';

export type SocketAccessFields<M extends keyof ModelTypeMap = keyof ModelTypeMap> = {
  userIdField?: keyof ModelTypeMap[M] & string;
  fields: (keyof ModelTypeMap[M])[] | 'all';
};

export type SocketAccessFieldsByModel = {
  [M in keyof ModelTypeMap]?: SocketAccessFields<M>;
};

const permissionRulesModels: SocketAccessFieldsByModel = Object.fromEntries(
  modelNames
    .filter((modelName) => hasModelColumn(prismaMap, modelName, 'permissionRules'))
    .map((modelName) => [
      modelName,
      {
        fields: hasModelColumn(prismaMap, modelName, 'deletedAt')
          ? ['deletedAt', 'permissionRules']
          : ['permissionRules'],
      },
    ]),
);

export const socketAccessFieldsByModel: SocketAccessFieldsByModel = {
  ...permissionRulesModels,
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

const makeCollectSocketAccessChange =
  (fieldsByModel: SocketAccessFieldsByModel) => async (options: HookOptions) => {
    const accessFields = fieldsByModel[options.model as keyof ModelTypeMap];
    if (!accessFields) return;
    const { fields, userIdField } = accessFields;
    const isRemoval = isDeleteAction(options.action);
    for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
      if (
        isBindableOwnerModel(options.model) &&
        isTenantPermissionRulesChange(options.action, { previous, result })
      ) {
        db.onCommitCollect('socketAccessChange', null, publishSocketAccessChange);
        continue;
      }
      if (!isRemoval && fields !== 'all') {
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

export const registerSocketAccessChangeHook = (additionalModels?: SocketAccessFieldsByModel) => {
  const fieldsByModel: SocketAccessFieldsByModel = additionalModels
    ? { ...socketAccessFieldsByModel, ...additionalModels }
    : socketAccessFieldsByModel;
  return registerDbHook(
    'socketAccessChange',
    Object.keys(fieldsByModel),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    makeCollectSocketAccessChange(fieldsByModel),
  );
};
