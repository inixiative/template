// Database client with scope/transaction methods
export { db } from './client';
export type { Db, FinallyFn, FindForUpdateOptions } from './clientTypes';
// The same db for libraries that call createMany/updateMany, which db blocks: each runs as its AndReturn variant
export { dbAcceptingCreateManyAndUpdateMany } from './dbAcceptingCreateManyAndUpdateMany';
// Entitlement rows and the entries they hold
export * from './entitlements';
// Mutation lifecycle hooks
export {
  clearHookRegistry,
  DbAction,
  executeHooks,
  type HookFunction,
  type HookOptions,
  HookTiming,
  type ManyAction,
  type ModelHookOptions,
  registerDbHook,
  type SingleAction,
  snapshotHookRegistry,
  unregisterDbHook,
} from './extensions/hookRegistry';
// Prisma namespace for advanced types (Prisma.UserWhereInput, etc.)
export { Prisma } from './generated/client/client';
// Enum schemas (from prisma-zod-generator); one file each at @template/db/zod/enums/*
export * from './generated/zod/enums.gen';
// Scalar schemas (model schemas without relations)
export * from './generated/zod/scalarSchemas.gen';
export type { HydratedRecord } from './hydrate';
// Hydration
export {
  fetchCachedRecordWithTargetEntitlements,
  hydrate,
  hydrateMany,
} from './hydrate';
// Supersede lanes (last-claim-wins coordination batons)
export {
  claimLane,
  claimLaneUnlessNewerHolder,
  fetchSupersededBy,
  holdLaneWhileParked,
  type LaneClaim,
  type LaneStore,
  laneKey,
  markDisplacedHolder,
  type WatchedLane,
  watchLane,
} from './lanes';
// Attribute model capability (registry, DMMF/index validation, typed codec, operators, hook, utils)
export * from './lib/attributes';
export * from './lib/settings/fetchSettingDefinitionForRow';
export * from './lib/settings/fetchSettingResourceKinds';
// Distributed lock
export {
  type AcquireOptions,
  FindForUpdateLockTimeoutError,
  type Lock,
  LockLostError,
  type LockOptions,
  type LockRedis,
  type LockReleaseResult,
  type LockSetTarget,
  makeLock,
  maxSafeHeartbeatMs,
  singleFlightLock,
} from './lock';
// Redis client and cache utilities
export {
  CACHE_STATES,
  type CacheCheck,
  type CacheState,
  COMMAND_TIMEOUT_MS,
  cacheKey,
  checkCache,
  clearCacheKeysMatchingPattern,
  createRedisConnection,
  fetchThroughCache,
  flushRedis,
  listRollingCaches,
  MAX_ROLLING_CACHE_TARGETS,
  MIN_ROLLING_CACHE_INTERVAL_SECONDS,
  makeRollingCache,
  markCacheWritten,
  type RedisEval,
  type RedisNamespace,
  type RegisteredRollingCache,
  ROLLING_CACHE_LEAF_ATTEMPTS,
  ROLLING_CACHE_LEAF_BACKOFF_SECONDS,
  ROLLING_CACHE_TICK_SECONDS,
  type RollingCache,
  type RollingCacheComputeContext,
  type RollingCacheConfig,
  type RollingCacheFindManyArgs,
  type RollingCacheResultParams,
  type RollingCacheResults,
  type RollingCacheTarget,
  type RollingCacheTargets,
  type RollingCacheValue,
  type RollingCacheWrite,
  redisClient,
  redisNamespace,
  redisPublisher,
  redisSubscriber,
  rollingCacheByName,
  unregisterRollingCache,
  upsertCache,
} from './redis';
// Registries (schema-level configuration)
export * from './registries';
// biome-ignore lint/complexity/noBannedTypes: Prisma GetPayload generics require {}
export type PrismaBaseArgs = {};
export {
  fingerprintRawWhereLeaves,
  isRawWhereLeaf,
  RawWhereError,
} from '@inixiative/prisma-raw-where';
export { equalsSuppliedBind } from './registries/equalsSuppliedBind';
export {
  BIND_NAME_BY_OWNER_MODEL,
  BINDABLE_OWNER_MODELS,
  type BindableOwnerModel,
  conditionPolymorphicAxisPointsAtBoundRow,
  isArmColumns,
  isBindableOwnerModel,
  polymorphicBindings,
  polymorphicFkColumn,
  polymorphicFkColumns,
  polymorphicOwnerIdentity,
  requiredPolymorphicFkColumn,
  rowPolymorphicAxisPointsAt,
} from './registries/polymorphicAxisPointsAt';
export { polymorphicSchema } from './registries/polymorphicSchema';
export type {
  PolymorphicAxisField,
  PolymorphicAxisValue,
  PolymorphicFkColumn,
  PolymorphicModel,
  PolymorphicSchema,
  PolymorphicSchemaOptions,
  PolymorphicTarget,
} from './registries/polymorphicSchemaTypes';
// User with relations type and schema
export type {
  OrganizationUserWithEntitlements,
  SpaceUserWithEntitlements,
  UserWithRelations,
} from './types/userWithRelations';
// SQL utilities
export { aliasColumns } from './utils/aliasColumns';
export {
  type ApplyWriteDataOptions,
  applyWriteDataOverPreviousRow,
} from './utils/applyWriteDataOverPreviousRow';
// Type-safe delegate helpers (pass-the-delegate pattern)
export {
  type AnyCrudDelegate,
  type AnyDelegate,
  type Args,
  count,
  create,
  findFirst,
  findMany,
  findUnique,
  query,
  type Result,
  type RuntimeDelegate,
  update,
} from './utils/delegates';
// Rule references: the rows a stored rule names, as edges
export { fetchParentRows } from './utils/fetchParentRows';
export {
  fetchRuleReferenceTargetsDeletedAtForUpdate,
  type RuleReferenceTargetDeletedState,
} from './utils/fetchRuleReferenceTargetsDeletedAtForUpdate';
export { fetchSourceValues } from './utils/fetchSourceValues';
export { hasDeletedAt, PERMISSION_RULES_MODELS } from './utils/fieldMetadata';
export { fuzzyFieldFilter } from './utils/fuzzyFieldFilter';
export { hasTrigramIndex } from './utils/hasTrigramIndex';
export {
  type AncestorOwnerLookup,
  injectAncestorOwnerColumns,
} from './utils/injectAncestorOwnerColumns';
export { isTombstoneOnlyUpdate } from './utils/isTombstoneOnlyUpdate';
// Prisma error narrowing
export { isUniqueConstraintError } from './utils/isUniqueConstraintError';
export { isWriteConflictError } from './utils/isWriteConflictError';
// Model name utilities
export {
  type AccessorName,
  AccessorNames,
  accessorNames,
  accessorOfResource,
  isAccessorName,
  isModelName,
  type ModelName,
  ModelNames,
  type ModelTypeMap,
  modelNames,
  modelOfResource,
  resourceOfModel,
  toAccessor,
  toModelName,
} from './utils/modelNames';
// Relation introspection, derived from the generated prismaMap (single source of truth)
export {
  polymorphicArmColumns,
  polymorphicArmColumnValues,
  polymorphicArmRelation,
} from './utils/polymorphicArmColumns';
export { relationsOfModel } from './utils/prismaMapRelations';
export { isCleared, isPrismaNull, toPrismaJsonValue } from './utils/prismaNull';
export { pseudoRecord } from './utils/pseudoRecord';
export { relationToOwner } from './utils/relationToOwner';
export { revive } from './utils/revive';
export {
  isRuleReferenceableModel,
  RULE_REFERENCEABLE_MODELS,
} from './utils/ruleReferenceable';
export { RuleReferenceError } from './utils/ruleReferenceError';
export {
  type RuleReferenceRow,
  type RuleReferenceTarget,
  ruleReferenceTargets,
} from './utils/ruleReferenceHealth';
export {
  type DynamicRuleReference,
  dynamicRuleReferences,
  ruleReferences,
} from './utils/ruleReferences';
export { RuleValidationError } from './utils/ruleValidationError';
export {
  compiledSourceWhere,
  type SourceQueryScope,
  sourceQueryValues,
} from './utils/sourceQueryValues';
export { sourceQueryWhere } from './utils/sourceQueryWhere';
export { type RuleReferenceSource, syncRuleReferenceEdges } from './utils/syncRuleReferenceEdges';
export {
  modelsHeldUnderTenant,
  relationsToTenantOnParties,
  TENANT_COLUMNS,
  tenantRowsAbove,
  tenantRowsOnParties,
} from './utils/tenantRowsAbove';
export { type NodeContext, type NodeScope, walkWhere } from './utils/whereWalker';
export { assertRuleReferencesExist } from './validations/assertRuleReferencesExist';
export {
  type DeadRuleReference,
  deadRuleReferences,
  type ReferenceScope,
} from './validations/deadRuleReferences';
export {
  type ValidateRuleForLensOptions,
  validateRuleForLens,
} from './validations/validateRuleForLens';

// For model types: import from @template/db/client or @template/db/models
// For runtime enum values: import from @template/db/enums
