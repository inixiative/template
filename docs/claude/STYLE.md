# Style

<!-- toc:start -->

## Contents

- [Code Formatting](#code-formatting)
  - [Single-Line Early Exits](#single-line-early-exits)
  - [Atomic Files & Layer Placement](#atomic-files--layer-placement)
  - [Minimal Index Files](#minimal-index-files)
  - [Object & Collection Transforms](#object--collection-transforms)
- [Naming Conventions](#naming-conventions)
  - [Variable Prefixes](#variable-prefixes)
- [Imports](#imports)
  - [Path Aliases](#path-aliases)
  - [Never](#never)
- [TypeScript](#typescript)
  - [Prefer `type` Over `interface`](#prefer-type-over-interface)
  - [No TypeScript `enum`](#no-typescript-enum)
  - [Infer Types](#infer-types)
- [Comments & Logging](#comments--logging)
  - [No Comments](#no-comments)
  - [Minimal Logging](#minimal-logging)
- [Dependencies](#dependencies)

<!-- toc:end -->

Craft principles and falsifiable rejection tests live in [GREAT_PROGRAMMER.md](GREAT_PROGRAMMER.md).


---

## Code Formatting

- Semicolons
- Single quotes
- Trailing commas
- 2-space indent
- Arrow functions with explicit return types
- Named exports over default exports

### Single-Line Early Exits

```typescript
if (!user) throw makeError({ status: 404, message: 'Not found' });
if (!valid) return null;
```

### Atomic Files & Layer Placement

One file, one concept (typically one named export). Do not hide unrelated validators, diff builders, or multi-model logic inside a component, hook, barrel, or endpoint service as "internal helpers":

- **`.tsx` components stay UI-only:** queries, hooks, event wiring, and JSX live in the `.tsx` file. Extract non-trivial pure state derivations, diff/payload builders, and form validators into a sibling `.ts` module so they can be read and tested without React.
- **Hooks stay lifecycle-only:** hooks register lifecycle callbacks and call shared row/action utilities under `apps/api/src/hooks/shared/`. Put domain validators in dedicated files under `apps/api/src/modules/<model>/validations/`.
- **Compose services per model:** a multi-model endpoint service orchestrates per-model writers (using re-entrant `db.txn`) instead of writing two or three tables inline in one long service. Check sibling controllers as well as `lib/`/`utils/` before writing a model upsert.
- **Keep soft-delete scoping in `db`:** never hand-write `deletedAt: null` in query `where` clauses — rely on the default scope or wrap reads inside `db.withDeleted(...)` with `db.withoutDeleted(...)` (enforced by `no-manual-deleted-at-null.sh`).

### Minimal Index Files

Only at module level and package level - not nested. Barrel `index.ts` files re-export siblings (or mount module routers/registries) and hold no functions, validators, classes, or control flow (enforced by `no-logic-in-barrels.sh`).

```typescript
// Good
#/hooks/webhooks/index.ts
packages/db/src/index.ts

// Bad - import directly instead
#/hooks/webhooks/constants/index.ts
```

### Object & Collection Transforms

Use `es-toolkit` core (`omit`, `pick`, `pickBy`, `omitBy`, `mapValues`, `mapKeys`, `keyBy`, `groupBy`, `countBy`, `zipObject`, `isEmptyObject`, `uniq`, `findKey`) — never `lodash`/`lodash-es`, `es-toolkit/compat`, or direct `isEqual` from `es-toolkit` (enforced by `no-lodash-es-toolkit-compat-or-direct-is-equal.sh`) — plus `@template/shared/utils/castArray`, `@template/shared/utils/isEqualValue` (for deep equality that handles Prisma `Decimal` and `Buffer`/`Uint8Array`), `@template/shared/utils/setValueAtPath`, and `readOwnPath` from `@inixiative/json-rules`, instead of hand-rolled `Object.fromEntries(...)` (enforced by `no-object-from-entries.sh`), `const next = { ...prev }; delete next[k]`, or `const { k: _unused, ...rest } = obj` tricks. `omit` and `pick` in `es-toolkit` always take an array of keys (`omit(obj, ['k'])`) and treat keys literally (no dotted-path parsing). Take one step where one exists: in server code, `Map.groupBy(rows, keyOf)` to loop over groups (it keeps each key's type, where `Object.entries(groupBy(...))` turns keys into strings; code the browser apps import, `packages/permissions` included, keeps `Object.entries(groupBy(...))` because Vite's default browser targets start before `Map.groupBy`), `uniq(values)` instead of `[...new Set(values)]`, `isEmptyObject(value)` instead of `Object.keys(value).length === 0`, and `@template/shared/utils/recordFromKeys` to build a record from a list of keys. Import `castArray`, `isEqualValue`, `recordFromKeys`, and `setValueAtPath` from their subpaths so browser bundles never pull in Node-only helpers from the `@template/shared/utils` barrel.

---

## Naming Conventions

| Pattern | Use For |
|---------|---------|
| `util` | Not `helper` |
| `services` | Not `handlers` |
| `make*` | Factories/curry |
| `validate*` | Guards: throw when the input is wrong, never return the problem. One that reports every problem at once collects them with `throwCollectedErrors`, or `throwCollectedErrorsAsync` when it awaits (`packages/shared/src/utils/`) |
| `get*` | Accessors |
| `is*` | Boolean checks |
| `txn` | The db transaction client, not `transaction` (accepted abbreviations: NAMING.md) |

### Variable Prefixes

| Prefix | Meaning |
|--------|---------|
| `_` | Unused binding (parameter, destructured field) |
| `__` | Private / internal: class privates, module-private state, object-literal internals ([NAMING.md → Underscore Prefix](NAMING.md#underscore-prefix)) |

```typescript
// Unused parameter
app.get('/', (_req, res) => res.send('ok'));

// Module-private state
let __cache: Map<string, unknown> | null = null;
export const getCache = () => __cache ??= new Map();
```

---

## Imports

### Path Aliases

| Alias | Use |
|-------|-----|
| `#/` | Internal imports (same app/package) |
| `@template/*` | Cross-package imports |

```typescript
// Internal
import { makeController } from '#/lib/utils/makeController';

// Cross-package
import { db } from '@template/db';
import { UserScalarSchema } from '@template/db/zod/models';

// NPM
import { z } from '@hono/zod-openapi';
```

### Never

- Relative imports (`../`)
- Deep imports into other packages

---

## TypeScript

### Prefer `type` Over `interface`

```typescript
type User = { id: string; name: string };
```

### No TypeScript `enum`

The rule is about the TS `enum` keyword. Use Prisma enums for domain values (see [DATABASE.md](DATABASE.md#enum-naming)) or a const object:

```typescript
const Status = { active: 'active', inactive: 'inactive' } as const;
```

### Infer Types

```typescript
// From Zod
type User = z.infer<typeof UserSchema>;

// From Prisma
import type { User } from '@template/db';
```

---

## Comments & Logging

### No Comments

Unless specifically requested or truly non-obvious.

### Minimal Logging

- One line per action
- No fancy ASCII art or emojis
- Scripts should be quiet (errors or final result only)

---

## Dependencies

**Never install at root level.**

| Package | Install Location |
|---------|------------------|
| API deps | `apps/api/package.json` |
| Web deps | `apps/web/package.json` |
| DB deps | `packages/db/package.json` |
