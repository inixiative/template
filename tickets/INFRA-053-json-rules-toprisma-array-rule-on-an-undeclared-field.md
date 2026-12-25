# INFRA-053 — json-rules: toPrisma refuses an array rule on a field the map does not declare

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Low · **Related:** json-rules #72 / 4.9.1 (condition slots standardized)

## Context

json-rules 4.9.1 made toPrisma refuse an element-wise array rule (`any` / `all` / `none`) over a
**declared** field that is not a list: a scalar column or a to-one relation, with the lens gate's
`arrayFitViolation` message, as check() already refused it.

One case is left. With a map, an array rule over a field the map does **not** declare (a typo, a
removed column) still compiles to a nested filter Prisma rejects only at query time:

| Rule on `User` (rails map) | `toPrisma` | `check()` | `toWhereSql` |
|---|---|---|---|
| `{ field: 'nope', arrayOperator: 'any', condition: { field: 'title', operator: 'exists' } }` | `{ nope: { some: … } }` | absent reads as empty: no match | throws "is not a field the map declares" |

A constant condition folds first (`any: false` → match nothing), which agrees with check()'s
absent-as-empty reading; a non-constant one is the junk filter above.

## Shape

In `compileArrayRule` (`src/toPrisma/array.ts`), beside `refuseArrayOverSingleValue`: when a map
is given and `walkFieldPath` returns `fallback`, refuse with toWhereSql's wording. Decide first
whether check()'s "absent reads as empty" should instead compile to the empty-array answer
(`holdsForEmpty`), since an undeclared field under a map is more likely a typo than data; ask Aron
which reading wins before building.

## Tests

The rails agreement matrix (`test/rails.agreement.test.ts`) gains the row above for a constant and a
non-constant condition.
