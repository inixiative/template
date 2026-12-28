/**
 * @atlas
 * @kind constructor, registry
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 * @constructs factory
 */
import { db } from '@template/db/client';
import { prismaMap } from '@template/db/generated/prismaMap';
import { withDiscriminatorDefaults } from '@template/db/registries/discriminatorDefaults';
import { withDualPolymorphismIds } from '@template/db/registries/dualPolymorphismIds';
import { polymorphismConfigForModel } from '@template/db/registries/falsePolymorphism';
import { polymorphicFkColumns } from '@template/db/registries/polymorphicAxisPointsAt';
import { mergeDependencies } from '@template/db/test/dependencyInference';
import {
  assertDiscriminatorsChosen,
  assertNoDiscriminatorDefaults,
  assertParentFollowsAxes,
  assertSelectedForeignKeys,
} from '@template/db/test/factoryPolymorphism';
import type {
  BuildContext,
  BuildOverrides,
  BuildResult,
  CreateInputOf,
  DependencyConfig,
  Factory,
  FactoryConfig,
  ModelName,
  ModelOf,
  Serialized,
  WhereUniqueOf,
} from '@template/db/test/factoryTypes';
import { injectAncestorOwnerColumns } from '@template/db/utils/injectAncestorOwnerColumns';
import { toAccessor } from '@template/db/utils/modelNames';
import { mapValues } from 'es-toolkit';

const serializeEntity = <T>(obj: T): Serialized<T> => {
  if (obj === null || obj === undefined) {
    return obj as Serialized<T>;
  }

  if (obj instanceof Date) {
    return obj.toISOString() as Serialized<T>;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => serializeEntity(item)) as Serialized<T>;
  }

  if (typeof obj === 'object') {
    return mapValues(obj as Record<string, unknown>, (value) =>
      serializeEntity(value),
    ) as Serialized<T>;
  }

  return obj as Serialized<T>;
};

const autoInjectDbFields = (modelName: ModelName): Record<string, unknown> => {
  const model = prismaMap.models[modelName];
  if (!model) return {};

  const fieldNames = new Set(Object.keys(model.fields));
  const injected: Record<string, unknown> = {};

  // uuidv7 (not faker's v4) — matches the schema's `dbgenerated("uuidv7()")`
  // default, so factory-created rows share the same id format as production
  // rows. The middleware enforces v7 when addressing rows by `:id`.
  if (fieldNames.has('id')) injected.id = Bun.randomUUIDv7();
  if (fieldNames.has('createdAt')) injected.createdAt = new Date();
  if (fieldNames.has('updatedAt')) injected.updatedAt = new Date();
  if (fieldNames.has('deletedAt')) injected.deletedAt = null;

  return injected;
};

// Random offset ensures uniqueness across test runs even if cleanup fails
const sessionOffset = Math.floor(Math.random() * 1_000_000);
let globalSeq = sessionOffset;

export const nextFactorySequenceNumber = () => ++globalSeq;
export const resetSequence = () => {
  globalSeq = sessionOffset;
};

type RegisteredFactory = {
  defaults: () => Partial<unknown>;
  dependencies: Record<string, DependencyConfig>;
};

const factoryRegistry = new Map<ModelName, RegisteredFactory>();

const foreignKeyGiven = (dep: DependencyConfig, scalarFields: Record<string, unknown>) =>
  (typeof dep.foreignKey === 'string' ? [dep.foreignKey] : Object.values(dep.foreignKey)).every(
    (field) => scalarFields[field] != null,
  );

export const registeredDependencies = (modelName: ModelName) =>
  factoryRegistry.get(modelName)?.dependencies ?? {};

export const registeredDefaults = (modelName: ModelName) =>
  factoryRegistry.get(modelName)?.defaults;

export const registerFactory = <K extends ModelName>(
  modelName: K,
  config: FactoryConfig<K>,
): Factory<K> => {
  const dependencies = mergeDependencies(modelName, config.dependencies);
  assertNoDiscriminatorDefaults(modelName, config.defaults() as Record<string, unknown>);

  factoryRegistry.set(modelName, {
    defaults: config.defaults as () => Partial<unknown>,
    dependencies,
  });

  const generate = async <O extends BuildOverrides<K> | undefined>(
    persist: boolean,
    overrides?: O,
    context?: BuildContext,
    upsertWhere?: WhereUniqueOf<K>,
  ): Promise<BuildResult<K, O>> => {
    const ctx: BuildContext = context ?? {};

    const scalarFields: Record<string, unknown> = {};
    const relationFields: Record<string, unknown> = {};

    if (overrides) {
      const overrideEntries = overrides as Record<string, unknown>;
      for (const key in overrideEntries) {
        const overrideValue = overrideEntries[key];
        if (dependencies[key]) {
          relationFields[key] = overrideValue;
        } else {
          scalarFields[key] = overrideValue;
        }
      }
    }

    const merged: Record<string, unknown> = {
      ...autoInjectDbFields(modelName),
      ...config.defaults(),
      ...scalarFields,
    };

    Object.assign(merged, withDiscriminatorDefaults(modelName, merged));
    assertDiscriminatorsChosen(modelName, merged);

    // Source and target can share a model while only one overrides the supplied parent.
    const supplied = persist ? undefined : { ...context };
    const parentsByColumn = persist ? undefined : new Map<string, Record<string, unknown>>();
    for (const [fieldName, dep] of Object.entries(dependencies)) {
      const relationValue = relationFields[fieldName];
      const registered = factoryRegistry.get(dep.modelName);

      if (!registered) {
        throw new Error(
          `Dependency factory not registered: ${dep.modelName}. Import it before using.`,
        );
      }

      const depAccessor = toAccessor(dep.modelName);

      if (relationValue !== undefined) {
        // If passing an existing entity (has .id), use it directly
        if (typeof relationValue === 'object' && relationValue !== null && 'id' in relationValue) {
          (ctx as Record<string, unknown>)[depAccessor] = relationValue;
        } else {
          const depFactory = registerFactory(dep.modelName, {
            defaults: registered.defaults as () => Partial<CreateInputOf<typeof dep.modelName>>,
          });
          await (persist
            ? depFactory.create(relationValue as never, ctx)
            : depFactory.build(relationValue as never, ctx));
        }
      } else if (!ctx[depAccessor] && dep.required && !foreignKeyGiven(dep, scalarFields)) {
        assertParentFollowsAxes(modelName, merged, dep.modelName);
        const depFactory = registerFactory(dep.modelName, {
          defaults: registered.defaults as () => Partial<CreateInputOf<typeof dep.modelName>>,
        });
        await (persist ? depFactory.create(undefined, ctx) : depFactory.build(undefined, ctx));
      }

      if (dep.foreignKey && ctx[depAccessor]) {
        const fromContext = relationValue === undefined ? supplied?.[depAccessor] : undefined;
        const depEntity = (fromContext ?? ctx[depAccessor]) as Record<string, unknown>;

        if (parentsByColumn && typeof dep.foreignKey !== 'string' && dep.foreignKey.id) {
          parentsByColumn.set(dep.foreignKey.id, depEntity);
        }

        // Two protections layered here:
        // 1. Scalar overrides win — when a model has two deps that share a
        //    modelName (e.g. Inquiry's sourceUser + targetUser both → User),
        //    they also share `ctx[depAccessor]`, so the second iteration
        //    would clobber an explicit FK override.
        // 2. Polymorphism gate — for polymorphic models, an FK is only valid
        //    when the discriminator value selects it. Don't auto-pull a FK
        //    from incidental ctx if the discriminator forbids it (e.g.
        //    Inquiry { targetModel: 'admin' } must not gain a
        //    targetOrganizationId just because orgCtx carries one).
        const polyConfig = polymorphismConfigForModel(modelName);
        const fkAllowed = (fkField: string): boolean => {
          if (!polyConfig) return true;
          const axis = polyConfig.axes.find((a) => Object.values(a.fkMap).flat().includes(fkField));
          if (!axis) return true;
          const discriminator = merged[axis.field] as string | undefined;
          if (!discriminator) return true;
          return polymorphicFkColumns(modelName, axis.field, discriminator).includes(fkField);
        };

        if (typeof dep.foreignKey === 'string') {
          if (!(dep.foreignKey in scalarFields) && fkAllowed(dep.foreignKey)) {
            merged[dep.foreignKey] = depEntity[dep.foreignKey];
          }
        } else {
          for (const [targetField, sourceField] of Object.entries(dep.foreignKey)) {
            if (sourceField in scalarFields) continue;
            if (!fkAllowed(sourceField)) continue;
            merged[sourceField] = depEntity[targetField];
          }
        }
      }
    }

    if (!parentsByColumn) await injectAncestorOwnerColumns(modelName, merged);
    else
      await injectAncestorOwnerColumns(modelName, merged, (parent, id, column) => {
        const key = toAccessor(parent);
        const row = parentsByColumn.get(column) ?? ctx[key];
        if (!id || !row || row.id !== id || !('ownerModel' in row))
          throw new Error(
            `build${modelName}: ${column} requires a matching ${parent} in context.${key}`,
          );
        return row;
      });

    assertSelectedForeignKeys(modelName, merged);
    Object.assign(merged, withDualPolymorphismIds(modelName, merged));

    const persistEntity = async () => {
      const delegate = db.delegate(modelName);
      if (upsertWhere)
        return (await delegate.upsert({
          where: upsertWhere,
          create: merged,
          update: {},
        })) as ModelOf<K>;
      return (await delegate.create({ data: merged })) as ModelOf<K>;
    };
    const entity: ModelOf<K> = persist ? await persistEntity() : (merged as ModelOf<K>);

    // Add non-enumerable __serialize() method to convert Date fields to ISO strings
    Object.defineProperty(entity, '__serialize', {
      value: function __serialize() {
        return serializeEntity(this);
      },
      enumerable: false,
      writable: false,
      configurable: true,
    });

    // Type assertion needed because __serialize() is added at runtime
    const entityWithSerialize = entity as BuildResult<K, O>['entity'];

    (ctx as Record<string, unknown>)[toAccessor(modelName)] = entityWithSerialize;

    return { entity: entityWithSerialize, context: ctx } as BuildResult<K, O>;
  };

  return {
    build: (overrides, context) => generate(false, overrides, context),
    create: (overrides, context) => generate(true, overrides, context) as Promise<BuildResult<K>>,
    upsert: (where, overrides, context) =>
      generate(true, overrides, context, where) as Promise<BuildResult<K>>,
  };
};
