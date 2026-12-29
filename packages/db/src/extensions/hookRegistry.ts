/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */

import type { AsyncLocalStorage } from 'node:async_hooks';
import type { BridgedContext } from '@template/db/clientTypes';
import type { Prisma } from '@template/db/generated/client/client';
import type { ModelName, ModelTypeMap } from '@template/db/utils/modelNames';
import { LogScope, log } from '@template/shared/logger';
import { castArray } from '@template/shared/utils/castArray';

export enum DbAction {
  create = 'create',
  createManyAndReturn = 'createManyAndReturn',
  update = 'update',
  updateManyAndReturn = 'updateManyAndReturn',
  delete = 'delete',
  deleteMany = 'deleteMany',
  upsert = 'upsert',
}

export enum HookTiming {
  before = 'before',
  after = 'after',
}

export type SingleAction = DbAction.create | DbAction.update | DbAction.delete | DbAction.upsert;
export type ManyAction =
  | DbAction.createManyAndReturn
  | DbAction.updateManyAndReturn
  | DbAction.deleteMany;

type HookOptionsBase = {
  model: ModelName;
  operation: string;
  args: unknown;
};

// T is the model's record shape. Defaults to Record<string, unknown> for
// hooks that don't care about the specific model type. Single-model
// registrations infer T and args from Prisma's TypeMap automatically.
type SingleHookOptions<
  T = Record<string, unknown>,
  A extends SingleAction = SingleAction,
> = HookOptionsBase & {
  action: A;
  result?: T;
  previous?: T;
};

type ManyHookOptions<
  T = Record<string, unknown>,
  A extends ManyAction = ManyAction,
> = HookOptionsBase & {
  action: A;
  result?: T[];
  previous?: T[];
};

export type HookOptions<T = Record<string, unknown>, A extends DbAction = DbAction> =
  | (Extract<A, SingleAction> extends never
      ? never
      : SingleHookOptions<T, Extract<A, SingleAction>>)
  | (Extract<A, ManyAction> extends never ? never : ManyHookOptions<T, Extract<A, ManyAction>>);

type ModelHookOption<K extends ModelName, A extends DbAction> = A extends DbAction
  ? A extends SingleAction
    ? {
        model: K;
        operation: string;
        action: A;
        args: Prisma.TypeMap['model'][K]['operations'][A]['args'];
        result?: ModelTypeMap[K];
        previous?: ModelTypeMap[K];
      }
    : {
        model: K;
        operation: string;
        action: A;
        args: Prisma.TypeMap['model'][K]['operations'][A]['args'];
        result?: ModelTypeMap[K][];
        previous?: ModelTypeMap[K][];
      }
  : never;

export type ModelHookOptions<
  K extends ModelName,
  A extends DbAction = DbAction,
> = ModelName extends K
  ? HookOptions<Record<string, unknown>, A>
  : K extends ModelName
    ? ModelHookOption<K, A>
    : never;

export type HookFunction<T = Record<string, unknown>, A extends DbAction = DbAction> = (
  options: HookOptions<T, A>,
) => Promise<void>;

const registeredHooks: {
  [model: string]: {
    [timing in HookTiming]: {
      [action in DbAction]?: HookFunction[];
    };
  };
} = {};

const hookRegistry = new Set<string>();

const hookRegistrations = new Map<
  string,
  { targets: string[]; timing: HookTiming; actions: DbAction[]; hook: HookFunction }
>();
// Hooks run on a Prisma continuation where the caller's async-local storage has not survived. A hook
// that reads an ambient context declares its store here and db.txn carries the value across.
const bridgedStores = new Set<AsyncLocalStorage<unknown>>();

export function registerDbHook<K extends ModelName, const A extends DbAction = DbAction>(
  name: string,
  model: K,
  timing: HookTiming,
  actions: readonly A[],
  hook: (options: ModelHookOptions<K, A>) => Promise<void>,
  bridges?: AsyncLocalStorage<unknown>[],
): void;
export function registerDbHook<T = Record<string, unknown>, const A extends DbAction = DbAction>(
  name: string,
  model: string | readonly string[] | '*',
  timing: HookTiming,
  actions: readonly A[],
  hook: HookFunction<T, A>,
  bridges?: AsyncLocalStorage<unknown>[],
): void;
export function registerDbHook(
  name: string,
  model: string | readonly string[] | '*',
  timing: HookTiming,
  actions: readonly DbAction[],
  hook: (options: never) => Promise<void>,
  bridges: AsyncLocalStorage<unknown>[] = [],
): void {
  if (hookRegistry.has(name)) {
    log.warn(`Hook '${name}' already registered - skipping duplicate`, LogScope.hook);
    return;
  }

  if (!actions.length) {
    throw new Error('Hook registration requires at least one action');
  }

  const normalizedActions = [...actions];
  const normalizedHook = hook as unknown as HookFunction;

  hookRegistry.add(name);
  hookRegistrations.set(name, {
    targets: [...castArray(model)],
    timing,
    actions: normalizedActions,
    hook: normalizedHook,
  });
  for (const store of bridges) bridgedStores.add(store);

  for (const target of castArray(model)) {
    registeredHooks[target] ??= {
      [HookTiming.before]: {},
      [HookTiming.after]: {},
    };

    for (const action of normalizedActions) {
      registeredHooks[target][timing][action] ??= [];
      registeredHooks[target][timing][action]!.push(normalizedHook);
    }
  }
}

export const unregisterDbHook = (name: string) => {
  const registration = hookRegistrations.get(name);
  if (!registration) return;

  for (const target of registration.targets) {
    const timingHooks = registeredHooks[target]?.[registration.timing];
    if (!timingHooks) continue;

    for (const action of registration.actions) {
      const hooks = timingHooks[action];
      if (hooks) timingHooks[action] = hooks.filter((hook) => hook !== registration.hook);
    }
  }

  hookRegistry.delete(name);
  hookRegistrations.delete(name);
};

export const hasHooksFor = (model: string): boolean =>
  '*' in registeredHooks || model in registeredHooks;

// why: global hooks wrap model hooks, so model hooks check the write global hooks shaped.
const orderHooks = (timing: HookTiming, modelHooks: HookFunction[], globalHooks: HookFunction[]) =>
  timing === HookTiming.before ? [...globalHooks, ...modelHooks] : [...modelHooks, ...globalHooks];

export const executeHooks = async (timing: HookTiming, options: HookOptions) => {
  const modelHooks = registeredHooks[options.model]?.[timing]?.[options.action] || [];
  const globalHooks = registeredHooks['*']?.[timing]?.[options.action] || [];

  for (const hook of orderHooks(timing, modelHooks, globalHooks)) {
    await hook(options);
  }
};

// Read in the caller frame at db.txn() open, where storage is still reliable. Values are carried by
// reference, so a hook mutating one is mutating the caller's object.
export const captureBridgedContext = (): BridgedContext =>
  [...bridgedStores].map((store) => [store, store.getStore()]);

export const runInBridgedContext = <TResult>(
  bridgedContext: BridgedContext,
  fn: () => TResult,
): TResult => {
  const enter = (index: number): TResult => {
    if (index === bridgedContext.length) return fn();
    const [store, value] = bridgedContext[index]!;
    return store.run(value, () => enter(index + 1));
  };
  return enter(0);
};

// The test tracker belongs to the test process, not to any one test: the db client registers it
// once, so clearing a test's hooks must not take it with them or every later file stops tracking.
const PROCESS_HOOKS = new Set(['testTracker']);

/** Returns a restore that unregisters every hook added since, leaving hooks registered before untouched. */
export const snapshotHookRegistry = (): (() => void) => {
  const before = new Set(hookRegistry);
  return () => {
    for (const name of [...hookRegistry])
      if (!before.has(name) && !PROCESS_HOOKS.has(name)) unregisterDbHook(name);
  };
};

export const clearHookRegistry = () => {
  for (const name of [...hookRegistry]) {
    if (!PROCESS_HOOKS.has(name)) unregisterDbHook(name);
  }
  bridgedStores.clear();
};
