# INFRA-053 — json-rules: toPrisma refuses an array rule on a field that is not a relation

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Low · **Related:** json-rules #72 (array-condition standardization)

## Context

With a map, `toPrisma` compiles an element-wise array rule (`any` / `all` / `none`) on a field the
map does not declare as a to-many relation into a Prisma filter that cannot run, while `check()`
throws or reads the field as empty. Measured on json-rules #72's branch against the rails map
(`test/rails/harness.ts`):

| Rule on `User` | `toPrisma` | `check()` on `{ name: 'Ann' }` |
|---|---|---|
| `{ field: 'name', arrayOperator: 'any', condition: { field: 'title', operator: 'exists' } }` (a String column) | `{ name: { some: { title: { not: null } } } }` | throws `name must be an array` |
| same on `nope` (a field the map does not declare) | `{ nope: { some: … } }` | `nope at least one element must match` (absent reads as empty) |

The rails must agree (json-rules CLAUDE.md, "check(), toSql, and toPrisma must always agree"); a
filter Prisma rejects at query time is a rail divergence that surfaces late, in the caller.

#72 folds constant conditions before the relation filter (`any: false` → match nothing, `none:
false` / `all: true` → match all), so on these fields a constant now compiles to `{}` / `{ OR: [] }`
instead of the junk filter: the gap is still there, only quieter for constants.

## Shape

`compileArrayRule` (`src/toPrisma/array.ts`), after the list / Json branch and before the fold,
refuses a field the map does not declare as a to-many relation when a map is given, with the same
error toWhereSql raises for it (`whereSql.ts buildArray`: "which is not a to-many relation" / "is
not a field the map declares"). Without a map the rule stays as today. Check the existing refusal
helpers in `src/errors.ts` (`noCompiledForm`) before adding one.

## Tests

The rails agreement matrix (`test/rails.agreement.test.ts`) gains the two rows above: check's answer,
and toPrisma refusing with the named error, for a constant and a non-constant condition each.
