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
  type Prisma,
  registerDbHook,
} from '@template/db';
import { isEqual } from 'lodash-es';
import { ALL_MUTATION_ACTIONS, changedPairs, type HookRow } from '#/hooks/shared/hookRows';
import { publishSocketAccessChange } from '#/ws/pubsub';

const accessFields = {
  User: [
    'deletedAt',
    'jwtVersion',
    'platformRole',
    'email',
    'emailVerified',
    'tenantPermissionRules',
  ],
  Organization: ['deletedAt', 'tenantPermissionRules'],
  Space: ['deletedAt', 'organizationId', 'tenantPermissionRules'],
  Token: [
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
  Integration: ['deletedAt', 'role', 'full', 'ownerModel', 'userId', 'spaceId', 'organizationId'],
  OrganizationUser: ['deletedAt', 'userId', 'organizationId', 'role'],
  SpaceUser: ['deletedAt', 'userId', 'organizationId', 'spaceId', 'role'],
  Session: ['userId', 'expiresAt', 'token'],
  Entitlement: [],
} satisfies Partial<Record<Prisma.ModelName, string[]>>;

type AccessModel = keyof typeof accessFields;

const affectedUser = (model: AccessModel, row: HookRow): string | null => {
  if (model === 'User' && row.tenantPermissionRules) return null;
  const id = model === 'User' ? row.id : (row.userId ?? row.targetUserId);
  return typeof id === 'string' ? id : null;
};

const queueSocketAccessChange = async (options: HookOptions) => {
  const model = options.model as AccessModel;
  const removing = options.action === DbAction.delete || options.action === DbAction.deleteMany;
  for (const { previous, result } of changedPairs(options, { skipNoOp: true })) {
    if (!removing && model !== 'Entitlement') {
      if (!previous) continue;
      if (result && accessFields[model].every((key) => isEqual(previous[key], result[key])))
        continue;
    }
    for (const row of [previous, result]) {
      if (row)
        db.onCommitCollect('socketAccess', affectedUser(model, row), publishSocketAccessChange);
    }
  }
};

export const registerSocketAccessHook = () =>
  registerDbHook(
    'socketAccess',
    Object.keys(accessFields),
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    queueSocketAccessChange,
  );
