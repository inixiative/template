# Style

<!-- toc:start -->

## Contents

- [Code Formatting](#code-formatting)
  - [Single-Line Early Exits](#single-line-early-exits)
  - [Atomic Files](#atomic-files)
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

### Atomic Files

One file, one named export (unless helpers are internal).

### Minimal Index Files

Only at module level and package level - not nested.

```typescript
// Good
#/hooks/webhooks/index.ts
packages/db/src/index.ts

// Bad - import directly instead
#/hooks/webhooks/constants/index.ts
```

### Object & Collection Transforms

Use `lodash-es` (`omit`, `pick`, `pickBy`, `omitBy`, `mapValues`, `mapKeys`, `keyBy`, `groupBy`, `countBy`) instead of hand-rolled `Object.fromEntries(Object.entries(...).filter/map(...))`, `const next = { ...prev }; delete next[k]`, or `const { k: _unused, ...rest } = obj` tricks. When keys can contain dots or brackets (e.g. setting keys or filter paths), use `omitBy`/`pickBy` instead of `omit`/`pick` so Lodash does not parse them as nested paths.

---

## Naming Conventions

| Pattern | Use For |
|---------|---------|
| `util` | Not `helper` |
| `services` | Not `handlers` |
| `make*` | Factories/curry |
| `validate*` | Guards |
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
