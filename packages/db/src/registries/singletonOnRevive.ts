/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { ModelName } from '@template/db/utils/modelNames';

export type SingletonOnReviveRule = {
  /** Columns forming the uniqueness scope (all must be non-null for the singleton constraint to apply). */
  scopeFields: readonly string[];
  /** Column carrying the singleton value (e.g. `isIdentity`). */
  singletonField: string;
  /** Value that claims the singleton slot (e.g. `true`). */
  singletonValue: unknown;
  /** Value written when another not-deleted row already holds the slot (e.g. `false`). */
  demotedValue: unknown;
};

// Conditional singletons backed by a partial unique index
// (`WHERE singletonField = singletonValue AND deletedAt IS NULL`). When a tombstoned row carrying
// `singletonValue` is revived by cascade, another sibling may have claimed the slot while it was
// tombstoned. Non-colliding rows keep their value; colliding rows are demoted to `demotedValue`
// so parent revival succeeds instead of failing with a unique constraint error.
export const SINGLETON_ON_REVIVE = {
  ProjectIntegrationResource: {
    scopeFields: ['projectIntegrationId'],
    singletonField: 'isIdentity',
    singletonValue: true,
    demotedValue: false,
  },
} as const satisfies Partial<Record<ModelName, SingletonOnReviveRule>>;

export const singletonOnReviveRule = (model: string): SingletonOnReviveRule | undefined =>
  Object.hasOwn(SINGLETON_ON_REVIVE, model)
    ? SINGLETON_ON_REVIVE[model as keyof typeof SINGLETON_ON_REVIVE]
    : undefined;
