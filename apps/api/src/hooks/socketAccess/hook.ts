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
  registerDbHook,
} from '@template/db';
import { isEqual, pick } from 'lodash-es';
import { ALL_MUTATION_ACTIONS, changedPairs, type HookRow } from '#/hooks/shared/hookRows';
import { publishSocketAccessChange } from '#/ws/pubsub';

type AccessChange<M extends keyof ModelTypeMap> = {
  userIdField?: keyof ModelTypeMap[M] & string;
  fields: (keyof ModelTypeMap[M])[] | 'all';
};

const accessChanges = {
  User: {
    userIdField: 'id',
    fields: [
      'deletedAt',
      'jwtVersion',
      'platformRole',
      'email',
      'emailVerified',
      'tenantPermissionRules',
    ],
  },
  Organization: { fields: ['deletedAt', 'tenantPermissionRules'] },
  Space: { fields: ['deletedAt', 'organizationId', 'tenantPermissionRules'] },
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
  Session: { userIdField: 'userId', fields: ['userId', 'expiresAt', 'token'] },
  Entitlement: { userIdField: 'targetUserId', fields: 'all' },
} satisfies { [M in keyof ModelTypeMap]?: AccessChange<M> };

type AccessModel = keyof typeof accessChanges;

const affectedUserId = (field: string | undefined, row: HookRow): string | null => {
  const id = field && row[field];
  return typeof id === 'string' ? id : null;
};

const collectSocketAccessChange = async (options: HookOptions) => {
  const change = accessChanges[options.model as AccessModel];
  const { fields } = change;
  const isRemoval = options.action === DbAction.delete || options.action === DbAction.deleteMany;
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    if (!isRemoval && fields !== 'all') {
      if (!previous) continue;
      if (result && isEqual(pick(previous, fields), pick(result, fields))) continue;
    }
    const rulesChanged = !isEqual(previous?.tenantPermissionRules, result?.tenantPermissionRules);
    const field = !rulesChanged && 'userIdField' in change ? change.userIdField : undefined;
    for (const row of [previous, result]) {
      if (row)
        db.onCommitCollect(
          'socketAccessChange',
          affectedUserId(field, row),
          publishSocketAccessChange,
        );
    }
  }
};

export const registerSocketAccessHook = () =>
  registerDbHook(
    'socketAccessChange',
    Object.keys(accessChanges),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    collectSocketAccessChange,
  );
