<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# @inixiative/field-map: Warden knowledge (template)

**Routing:** Is this about @inixiative/field-map (v0.1.2): FieldMap / FieldMapModel / FieldMapField / FieldMapBridge / FieldMapConfig, field-map generate CLI writing packages/db/src/generated/prismaMap.gen.ts (in db:generate), prismaMap, schemaMapWithoutPermissions, map reading & traversal (getModel / getField / walkPath / primaryKeyFields / relationKeys), compile-time path types, or JSON Schema / OpenAPI conversion (fromJsonSchema / toJsonSchema)? Jobs: generating or inspecting prismaMap, reading field metadata or relations across packages without a local copy of field shapes, or declaring cross-map bridges.

## Glossary

**@inixiative/field-map**
Installed schema-map library (`^0.1.2` in `@template/db`, `@template/permissions`, `@template/shared`, `@template/sdk`, `@template/email`, `api`).

**prismaMap**
Generated `FieldMap` of all Prisma models, scalar/enum/relation fields, keys, and `@permissions(...)` / `@atlas` annotations written to `packages/db/src/generated/prismaMap.gen.ts` by `field-map generate` during `bun run db:generate`.

**schemaMapWithoutPermissions**
Template's base map bundle (`packages/db/src/schemaMap.ts`) combining `maps: { db: prismaMap, actor: ... }` and declared bridges before `packages/permissions/src/rebac/schema.ts` adds `permissions`.

**FieldMap / FieldMapModel / FieldMapField**
The pure JSON-serializable schema representation shared by `@inixiative/json-rules`, `@inixiative/permissions`, `@inixiative/rules-builder`, and template's DMMF validators.

**FieldMapBridge**
Declared cross-map join between two named maps (e.g. `db` <-> `actor` supplied rows) used by lenses and ReBAC rules.

## 1. What this Warden covers

The `@inixiative/field-map@0.1.2` library as installed and used in `template` — generating `prismaMap.gen.ts`, reading models/fields/keys/relations through its readers, compile-time path types, and JSON Schema conversion.

### When NOT to speak
- Writing json-rules conditions or lenses on top of a FieldMap -> `json-rules`, `lenses`, `lens-model`, `lens-usage`.
- Writing ReBAC permission rules over `schemaMap` -> `permissions-rebac` / `lib-permissions`.
- Prisma schema authoring, migrations, or DB client usage -> `data-modeling` / `database-client`.

## 2. The domain

Every package in `template` reads schema metadata through `@inixiative/field-map` readers over `prismaMap` — never by parsing DMMF ad hoc or copying field shapes.

| Member | Use when | Not when |
|---|---|---|
| **`field-map generate` -> `prismaMap.gen.ts`** | Regenerating template's Prisma `FieldMap` after schema edits (`bun run db:generate`) | Hand-editing generated map files |
| **`@inixiative/field-map` readers** | Inspecting models, columns, relations, primary keys, or annotations at runtime/tests | Writing SQL or Prisma queries directly |
| **`fromJsonSchema` / JSON Schema converters** | Building a `FieldMap` for non-Prisma data (e.g. actor rows, OpenAPI payloads) | Prisma models (already in `prismaMap`) |

## 3. Everything that exists here, by class

### Class `lib-field-map`
- **prismaMap** `packages/db/src/generated/prismaMap.gen.ts` [primitive] Generated Prisma `FieldMap` consumed by DB validators, hydration, lenses, and permissions | Say: "read model fields or relations from prismaMap" | Use: `import { prismaMap } from '@template/db/generated/prismaMap'` | Reach: `packages/db/src/generated/prismaMap.gen.ts`
- **schemaMapWithoutPermissions** `packages/db/src/schemaMap.ts` [primitive] Base `SchemaMap` combining `db` (`prismaMap`), `actor` maps, and bridges | Say: "base field map and bridges for ReBAC" | Use: `import { schemaMapWithoutPermissions } from '@template/db/schemaMap'` | Reach: `packages/db/src/schemaMap.ts`

## 4. The specifics, in full

### Schema shape, identifiers & annotations

**Routing:** Is this about FieldMap, FieldMapDraft, Draft, ModelEntry, FieldEntry, ScalarField, EnumField, RelationField, SCALAR_TYPES, ScalarType, isScalarType, IndexEntry, IndexKind, FieldDefault, FieldDefaultValue, Annotations, AnnoValue, parseTagClasses, DbIdentifier, DbValue, tableName, columnName, storedValue, isScalarField, isEnumField, or hasColumn? Jobs: defining or typing a schema map, distinguishing scalar vs enum vs relation fields, mapping Prisma names to SQL table/column/enum DB values via @@map/@map brands, narrowing FieldEntry before DB lookup, representing indexes or @default literal vs generated values, or parsing /// @tagClass(...) doc-comment annotations.

## Glossary

- **FieldMap**: The canonical readonly schema map `{ models, enums? }`, keyed by Prisma model and field names.
- **FieldMapDraft**: Mutable deep-writable version of `FieldMap` (`Draft<FieldMap>`) used when constructing a map in place; assignable to `FieldMap`.
- **Draft<T>**: Recursive mapped type that strips `readonly` from arrays and object properties of a map type.
- **ModelEntry**: One model in `FieldMap.models` carrying optional `dbName`, required `fields`, optional `indexes`, and optional `annotations`.
- **FieldEntry**: Discriminated union `ScalarField | EnumField | RelationField` keyed on `kind` (`'scalar' | 'enum' | 'object'`).
- **SCALAR_TYPES / ScalarType**: The 9 Prisma scalar column types supported by a field map: `String`, `Boolean`, `Int`, `BigInt`, `Float`, `Decimal`, `DateTime`, `Json`, `Bytes`.
- **DbIdentifier**: Unique-symbol branded `string` representing a resolved SQL table or column identifier (`@@map` / `@map`), produced only by `tableName` and `columnName`.
- **DbValue**: Unique-symbol branded `string` representing a resolved stored DB enum value (`@map` on an enum member), produced only by `storedValue`.
- **Column field**: A `ScalarField` or `EnumField` (narrowed by `hasColumn`); `RelationField` never has a physical column or `dbName`.
- **Sparse DB mapping**: `dbName` (on models/columns) and `valueDbNames` (on enum fields) are omitted when the Prisma name equals the DB name; resolvers handle the fallback.
- **FieldDefault**: Discriminated union of `{ kind: 'literal', value }` (safe to inject) and `{ kind: 'generated', expression }` (DB/Prisma evaluated, never injected).
- **IndexEntry / IndexKind**: Model-level `@@index`, `@@unique`, `@@id`, or `@@fulltext` declaration with ordered `fields`, optional `name`, and optional `annotations`.
- **Annotations / AnnoValue**: Bag of parsed `/// @tagClass(key: value)` doc-comment tags grouped by tag class name; `field-map` attaches no domain semantics to tag classes.
- **Identifier**: Collapsed foreign-key lookup representation (`string | { readonly [referencedField: string]: string }`), defined in `src/types.ts` and produced by `relationForeignKey`.
- **RelationInfo**: Flattened relation metadata (`field`, `targetModel`, `isList`, `isRequired`, `foreignKey`, `annotations?`), defined in `src/types.ts` and returned by `relationsOf`.

## 1. What this Warden covers

This Warden owns the core data model (`src/types.ts`), physical DB identifier resolution and field-kind type guards (`src/identifiers.ts`), and the `/// @tagClass(...)` annotation DSL parser (`src/annotations.ts`). Use it whenever code constructs, types, narrows, or inspects `FieldMap` nodes, translates Prisma names to physical SQL identifiers/enum values, or parses doc-comment annotations.

**When NOT to speak:**
- Do NOT speak for own-property lookups (`own`, `modelOf`, `fieldOf`), dotted-path walking (`fieldAtPath`, `relationTarget`), relation listing (`relationsOf`, `relationForeignKey`), column picking (`columnsOf`, `pickColumns`), or unique-key extraction (`uniqueKeysOf`) — defer to `map-reading-and-traversal`.
- Do NOT speak for compile-time path utility types (`ScalarPath`, `RelationPath`, `ModelNameOf`, `FieldNameOf`, etc.) or the 400k TypeScript instantiation budget — defer to `compile-time-paths`.
- Do NOT speak for reading Prisma v6/v7 clients or schema text, `Unsupported(...)` column extraction, `fieldMapModuleSource`, or the `field-map generate` CLI — defer to `prisma-readers-and-codegen`.
- Do NOT speak for converting Zod, JSON Schema, or OpenAPI schemas via `fieldMapFromJsonSchema` — defer to `json-schema-conversion`.
- Do NOT invent `json-rules` concepts here: `FieldKind`, path-grammar validation (no `.` or `:`), bridges, `FieldMapSet`, and projection/stitching live in `@inixiative/json-rules`, not `field-map`.

## 2. The domain

### How the primitives fit together

`@inixiative/field-map` defines **one** canonical, JSON-serializable schema shape. Every node type is `readonly` so a generated `as const satisfies FieldMap` object requires zero casting. Optional boolean/metadata flags (`isRequired`, `isList`, `isId`, `isUnique`, `dbName`, `fromFields`, `toFields`, `values`, `default`) mean "unknown" in hand-written maps; the Prisma readers always populate all boolean flags.

Every map key is the **Prisma-side name**. When crossing into SQL or physical storage, callers MUST narrow a `FieldEntry` using `hasColumn` / `isScalarField` / `isEnumField` and resolve via `tableName`, `columnName`, or `storedValue`. Those resolvers return `DbIdentifier` / `DbValue` branded strings so raw Prisma strings are rejected at compile time — preventing silent zero-row SQL bugs when an enum member has `@map("Social Post")` or a column has `@map("created_at")`.

### Sibling comparison: FieldEntry variants & guards

| Member | Kind / Shape | Use when | Not when |
| --- | --- | --- | --- |
| `ScalarField` + `isScalarField` | `kind: 'scalar'`, `type: ScalarType` | Inspecting a scalar column, `isId`, `isUnique`, `ScalarType`, or scalar `values` code list | Handling enum `valueDbNames` (use `isEnumField`) or relations |
| `EnumField` + `isEnumField` | `kind: 'enum'`, `type: string` | Resolving enum member DB values with `storedValue` or reading `values` / `valueDbNames` | Checking any column generally (use `hasColumn`) |
| `hasColumn` | `ScalarField \| EnumField` | Passing a field to `columnName(field, name)` or checking whether a field maps to a physical DB column | You specifically need `isId` (scalar-only) or `valueDbNames` (enum-only) |
| `RelationField` | `kind: 'object'`, `type: string` | Inspecting target model, `isList`, `relationName`, `fromFields`, `toFields` | Calling `columnName` — relations have no DB column and never carry `dbName` |
| `isScalarType` | `type is ScalarType` | Validating an untyped string against the 9 `SCALAR_TYPES` | Checking an already-typed `FieldEntry` (use `isScalarField`) |

### Sibling comparison: DB identifier resolvers vs raw strings

| Member | Input | Returns | Use when | Not when |
| --- | --- | --- | --- | --- |
| `tableName(model, modelName)` | `ModelEntry, string` | `DbIdentifier` | Building SQL table references (`@@map` fallback) | Calling Prisma client methods (which use Prisma model names) |
| `columnName(field, fieldName)` | `ScalarField \| EnumField, string` | `DbIdentifier` | Building SQL column references (`@map` fallback) | Passed a `RelationField` (compile error — narrow with `hasColumn` first) |
| `storedValue(field, member)` | `EnumField, string` | `DbValue` | Comparing/binding enum values in SQL (`@map` on enum member) | Passing a Prisma enum member to Prisma client (Prisma maps it automatically) |
| Plain Prisma name / open-coded `??` | `string` | `string` | Nothing needed for Prisma client calls | Raw SQL — bypasses brand safety and risks silent zero-row mismatches |

### Sibling comparison: `FieldMap` vs `FieldMapDraft`

| Member | Mutability | Use when | Not when |
| --- | --- | --- | --- |
| `FieldMap` | Deeply `readonly` | Function parameters, return types, `as const satisfies FieldMap` generated maps | Populating models/fields incrementally in code |
| `FieldMapDraft` / `Draft<T>` | Deeply writable | Building or transforming a schema map in place before returning as `FieldMap` | Public read-only API inputs (prefer `FieldMap`) |

### Errors thrown

None of the runtime functions in `src/types.ts`, `src/identifiers.ts`, or `src/annotations.ts` throw errors:
- `isScalarType`, `isScalarField`, `isEnumField`, `hasColumn` return booleans.
- `tableName`, `columnName`, `storedValue` fall back to the provided Prisma name when `dbName` / `valueDbNames[member]` is absent.
- `parseTagClasses` returns `undefined` when no `@tagClass(...)` pattern matches.

## 3. Everything that exists here, by class

### Class schema-types

- **FieldMap** `src/types.ts#FieldMap` [type] Root readonly schema map holding `models` and optional `enums` | Say: "schema map type", "top-level field map shape" | Use: `const map: FieldMap = { models: { ... }, enums: { ... } };` | Reach: `import type { FieldMap } from '@inixiative/field-map'`
- **FieldMapDraft** `src/types.ts#FieldMapDraft` [type] Mutable `Draft<FieldMap>` for constructing a map in place | Say: "mutable field map", "build a FieldMap incrementally" | Use: `const draft: FieldMapDraft = { models: {} };` | Reach: `import type { FieldMapDraft } from '@inixiative/field-map'`
- **Draft** `src/types.ts#Draft` [type] Generic recursive utility that strips `readonly` from arrays and objects | Say: "writable version of a readonly map type", "remove readonly deeply" | Use: `type MutableModel = Draft<ModelEntry>;` | Reach: `import type { Draft } from '@inixiative/field-map'`
- **ModelEntry** `src/types.ts#ModelEntry` [type] Single model declaration (`dbName?`, `fields`, `indexes?`, `annotations?`) | Say: "model entry type", "shape of a model in FieldMap" | Use: `const model: ModelEntry = map.models.User;` | Reach: `import type { ModelEntry } from '@inixiative/field-map'`
- **FieldEntry** `src/types.ts#FieldEntry` [type] Discriminated union `ScalarField | EnumField | RelationField` | Say: "any field in a model", "field entry union" | Use: `const field: FieldEntry = model.fields.id;` | Reach: `import type { FieldEntry } from '@inixiative/field-map'`
- **ScalarField** `src/types.ts#ScalarField` [type] Scalar column entry (`kind: 'scalar'`, `type: ScalarType`, `isId?`, `isUnique?`, `dbName?`, `values?`, `default?`, `annotations?`) | Say: "scalar column field type", "primitive column entry" | Use: `const f: ScalarField = { kind: 'scalar', type: 'String', isRequired: true };` | Reach: `import type { ScalarField } from '@inixiative/field-map'`
- **EnumField** `src/types.ts#EnumField` [type] Enum column entry (`kind: 'enum'`, `type`, `isUnique?`, `values?`, `dbName?`, `valueDbNames?`, `default?`, `annotations?`) | Say: "enum column field type", "mapped enum field" | Use: `const f: EnumField = { kind: 'enum', type: 'Role', values: ['ADMIN', 'USER'] };` | Reach: `import type { EnumField } from '@inixiative/field-map'`
- **RelationField** `src/types.ts#RelationField` [type] Relation entry (`kind: 'object'`, `type`, `isList?`, `isRequired?`, `relationName?`, `fromFields?`, `toFields?`, `annotations?`) | Say: "relation field type", "object field entry" | Use: `const r: RelationField = { kind: 'object', type: 'User', fromFields: ['authorId'], toFields: ['id'] };` | Reach: `import type { RelationField } from '@inixiative/field-map'`
- **SCALAR_TYPES** `src/types.ts#SCALAR_TYPES` [primitive] Readonly tuple of the 9 supported Prisma scalar names | Say: "list of scalar types", "supported Prisma scalars" | Use: `for (const t of SCALAR_TYPES) { ... }` | Reach: `import { SCALAR_TYPES } from '@inixiative/field-map'`
- **ScalarType** `src/types.ts#ScalarType` [type] Union of the 9 literal strings in `SCALAR_TYPES` | Say: "valid scalar type name", "Prisma scalar union" | Use: `const t: ScalarType = 'DateTime';` | Reach: `import type { ScalarType } from '@inixiative/field-map'`
- **isScalarType** `src/types.ts#isScalarType` [helper] Runtime type guard checking whether a value is one of `SCALAR_TYPES` | Say: "check if type name is a scalar", "validate scalar type string" | Use: `if (isScalarType(rawType)) { ... }` | Reach: `import { isScalarType } from '@inixiative/field-map'`
- **IndexKind** `src/types.ts#IndexKind` [type] Union `'index' | 'unique' | 'id' | 'fulltext'` | Say: "Prisma index kind", "block index type" | Use: `const k: IndexKind = 'unique';` | Reach: `import type { IndexKind } from '@inixiative/field-map'`
- **IndexEntry** `src/types.ts#IndexEntry` [type] Model-level index declaration (`kind`, `fields`, `name?`, `annotations?`) | Say: "index metadata on a model", "compound unique or id index" | Use: `const idx: IndexEntry = { kind: 'unique', fields: ['orgId', 'slug'] };` | Reach: `import type { IndexEntry } from '@inixiative/field-map'`
- **FieldDefault** `src/types.ts#FieldDefault` [type] Discriminated union of `literal` vs `generated` `@default(...)` metadata | Say: "column default metadata", "distinguish literal vs generated default" | Use: `if (field.default?.kind === 'literal') inject(field.default.value);` | Reach: `import type { FieldDefault } from '@inixiative/field-map'`
- **FieldDefaultValue** `src/types.ts#FieldDefaultValue` [type] Recursive JSON-like value allowed in a `literal` `FieldDefault` | Say: "literal default value type" | Use: `const v: FieldDefaultValue = ['a', 'b'];` | Reach: `import type { FieldDefaultValue } from '@inixiative/field-map'`
- **Identifier** `src/types.ts#Identifier` [type] Collapsed FK lookup shape (`string | { readonly [referencedField: string]: string }`) used by `relationForeignKey` | Say: "foreign key identifier type", "collapsed FK map" | Use: `const fk: Identifier | null = relationForeignKey(rel);` | Reach: `import type { Identifier } from '@inixiative/field-map'`
- **RelationInfo** `src/types.ts#RelationInfo` [type] Flattened relation descriptor returned by `relationsOf` | Say: "relation info shape", "relation traversal metadata" | Use: `const rels: RelationInfo[] = relationsOf(map, 'Inquiry');` | Reach: `import type { RelationInfo } from '@inixiative/field-map'`

### Class db-identifiers

- **DbIdentifier** `src/types.ts#DbIdentifier` [type] Unique-symbol branded `string` for resolved physical table or column names | Say: "branded SQL table or column name", "resolved DB identifier type" | Use: `const col = (c: DbIdentifier) => `"${c}"`;` | Reach: `import type { DbIdentifier } from '@inixiative/field-map'`
- **DbValue** `src/types.ts#DbValue` [type] Unique-symbol branded `string` for resolved stored enum DB values | Say: "branded enum DB value", "resolved stored enum value type" | Use: `const eq = (c: DbIdentifier, v: DbValue) => `${c} = '${v}'`;` | Reach: `import type { DbValue } from '@inixiative/field-map'`
- **tableName** `src/identifiers.ts#tableName` [primitive] Resolves a model's SQL table name (`@@map` if present, else `modelName`) as `DbIdentifier` | Say: "get SQL table name for model", "resolve @@map table name" | Use: `const tbl = tableName(model, 'BrandMissions');` | Reach: `import { tableName } from '@inixiative/field-map'`
- **columnName** `src/identifiers.ts#columnName` [primitive] Resolves a scalar or enum field's SQL column name (`@map` if present, else `fieldName`) as `DbIdentifier` | Say: "get SQL column name for field", "resolve @map column name" | Use: `if (hasColumn(f)) columnName(f, 'createdAt');` | Reach: `import { columnName } from '@inixiative/field-map'`
- **storedValue** `src/identifiers.ts#storedValue` [primitive] Resolves an enum member's stored DB string (`valueDbNames[member]` if present, else `member`) as `DbValue` | Say: "resolve @map on enum member", "get stored DB enum string" | Use: `if (isEnumField(f)) storedValue(f, 'SOCIAL_POST');` | Reach: `import { storedValue } from '@inixiative/field-map'`
- **isScalarField** `src/identifiers.ts#isScalarField` [helper] Type guard narrowing `FieldEntry` to `ScalarField` (`field.kind === 'scalar'`) | Say: "check if field is scalar", "narrow FieldEntry to ScalarField" | Use: `if (isScalarField(entry)) { ... }` | Reach: `import { isScalarField } from '@inixiative/field-map'`
- **isEnumField** `src/identifiers.ts#isEnumField` [helper] Type guard narrowing `FieldEntry` to `EnumField` (`field.kind === 'enum'`) | Say: "check if field is enum", "narrow FieldEntry to EnumField" | Use: `if (isEnumField(entry)) storedValue(entry, member);` | Reach: `import { isEnumField } from '@inixiative/field-map'`
- **hasColumn** `src/identifiers.ts#hasColumn` [helper] Type guard narrowing `FieldEntry` to `ScalarField | EnumField` (anything `columnName` accepts) | Say: "check if field has a DB column", "exclude relation fields" | Use: `if (hasColumn(entry)) columnName(entry, name);` | Reach: `import { hasColumn } from '@inixiative/field-map'`

### Class annotations-dsl

- **AnnoValue** `src/types.ts#AnnoValue` [type] Scalar or array value permitted inside an annotation (`string | number | boolean | readonly (string | number | boolean)[]`) | Say: "annotation value type", "parsed tag value" | Use: `const val: AnnoValue = field.annotations?.tree?.parent;` | Reach: `import type { AnnoValue } from '@inixiative/field-map'`
- **Annotations** `src/types.ts#Annotations` [type] Map of `tagClass -> { key: AnnoValue }` attached to models, fields, or indexes | Say: "annotations bag type", "parsed /// doc comment tags" | Use: `const ann: Annotations | undefined = model.annotations;` | Reach: `import type { Annotations } from '@inixiative/field-map'`
- **parseTagClasses** `src/annotations.ts#parseTagClasses` [primitive] Parses `@tagClass(key: value, ...)` annotations from doc-comment text into `Annotations | undefined` | Say: "parse /// annotations", "extract @tagClass tags from doc comment" | Use: `parseTagClasses('@tree(parent: true) @order(by: position, dir: asc)');` | Reach: `import { parseTagClasses } from '@inixiative/field-map'`

## 4. The specifics, in full

### Exact `SCALAR_TYPES` & Field Contracts (`src/types.ts`)

```ts
export const SCALAR_TYPES = [
  'String', 'Boolean', 'Int', 'BigInt', 'Float', 'Decimal', 'DateTime', 'Json', 'Bytes',
] as const;
export type ScalarType = (typeof SCALAR_TYPES)[number];
```

- **`ScalarField`**: `{ kind: 'scalar', type: ScalarType, isRequired?, isList?, isId?, isUnique?, dbName?, values?, default?, annotations? }`.
  - `isUnique` is true ONLY for field-level `@unique`; multi-field uniqueness lives in `ModelEntry.indexes` (`kind: 'unique'`) and does NOT set `isUnique` on member fields.
  - `isId` is true for field-level `@id` AND for member fields of a compound `@@id([a, b])` (use `uniqueKeysOf` to avoid treating compound `@@id` parts as single-field unique keys).
  - `values?: readonly string[]` may be set on a hand-written `String` scalar field to fix allowed code values (json-rules gates rule values against them just like an enum).
- **`EnumField`**: `{ kind: 'enum', type: string, isRequired?, isList?, isUnique?, values?, dbName?, valueDbNames?, default?, annotations? }`.
  - `values`: member names; when absent on a hand-written map, consumers fall back to `map.enums?.[field.type]`.
  - `dbName`: column rename from field-level `@map("...")`.
  - `valueDbNames`: sparse `{ [member]: dbString }` from member-level `@map("...")` inside the `enum` block. Distinct from `dbName`.
- **`RelationField`**: `{ kind: 'object', type: string, isList?, isRequired?, relationName?, fromFields?, toFields?, annotations? }`. Never carries `dbName`, `isId`, `isUnique`, or `default`. Back-relations have empty `fromFields: []` and `toFields: []` (or absent in hand-written maps).
- **`FieldDefault`**:
  - `{ kind: 'literal', value: FieldDefaultValue }`: safe static value (string, number, boolean, null, array, parsed Json object/array, exact string for `BigInt`/`Decimal`, enum member name).
  - `{ kind: 'generated', expression: string }`: DB/Prisma function (`now()`, `uuid()`, `autoincrement()`, `dbgenerated(...)`) or `Bytes` default — NEVER injected as a static literal.
- **Native DB types** (`@db.Text`, `@db.VarChar(36)`) are intentionally not represented in `FieldMap`.

### Branded DB Identifier Contract (`src/identifiers.ts`)

```ts
declare const dbBrand: unique symbol;
export type DbIdentifier = string & { readonly [dbBrand]: 'identifier' };
export type DbValue = string & { readonly [dbBrand]: 'value' };
```

- `tableName(model, modelName)` returns `(model.dbName ?? modelName) as DbIdentifier`.
- `columnName(field, fieldName)` accepts ONLY `ScalarField | EnumField` and returns `(field.dbName ?? fieldName) as DbIdentifier`.
- `storedValue(field, member)` accepts ONLY `EnumField` and returns `(field.valueDbNames?.[member] ?? member) as DbValue`.
- Because `DbIdentifier` and `DbValue` are distinct brands, passing a column where a value is expected or passing an unbranded Prisma string fails TypeScript compilation.

### Annotation DSL Grammar (`src/annotations.ts`)

- Pattern: `@(\w+)\(([^)]*)\)` — any prose outside `@tagClass(...)` is ignored; multiple tag classes may appear on one or multiple joined `///` lines.
- Payload: `key: value` pairs matched by `/(\w+)\s*:\s*(\[[^\]]*\]|"[^"]*"|[^,]+)/g`, so commas inside `[...]` arrays do not split the pair.
- Value coercion (`coerceScalar` / `coerceValue`):
  - `true` / `false` → `boolean`
  - `/^-?\d+(\.\d+)?$/` → `number`
  - `"..."` → unquoted `string`
  - bare word → `string`
  - `[a, b, ...]` → array of coerced scalars (empty items filtered out)
- Repeated tag classes merge keys in order (later key wins): `@tree(parent: true)\n@tree(parent: false, root: true)` → `{ tree: { parent: false, root: true } }`.
- Returns `undefined` when no `@tagClass(...)` is found so callers omit `annotations` cleanly.
- Placement binding (enforced by Prisma structure parser in `prisma-readers-and-codegen`): a contiguous `///` run binds to the model, field, or `@@index`/`@@unique`/`@@id`/`@@fulltext` immediately below it; any blank line or plain `//` breaks the binding.


---

### Map reading, traversal & keys

**Routing:** Is this about own, ownEntry, modelOf, fieldOf, fieldAtPath, relationTarget, relationTargetOf, relationsOf, relationForeignKey, columnsOf, pickColumns, uniqueKeysOf, docs/VERBS.md, or test/verbs.test.ts? Jobs: reading a model or field without Object.prototype pollution, walking dotted field or relation paths at runtime, listing a model’s relations or collapsing foreign keys into Identifier, listing column names or stripping included relations from a row, extracting all single and compound unique keys (@id, @unique, @@id, @@unique), or following the package verb and own-property invariants.

## Glossary

- **Own-property read**: Accessing a record key strictly via `Object.hasOwn(record, key)` so names inherited from `Object.prototype` (`toString`, `constructor`, `hasOwnProperty`, `__proto__`) read as absent.
- **own / ownEntry**: Low-level own-property record reader and get-or-create helper in `src/own.ts`.
- **putOwn**: Internal-only `src/own.ts` helper using `Object.defineProperty` so even a schema key named `__proto__` writes as an own enumerable data property.
- **modelOf / fieldOf**: Own-property lookups on `FieldMap` (or extended maps with `models[m].fields`, such as `json-rules` stitched/projected maps) that preserve literal union types over `as const` maps.
- **fieldAtPath**: Runtime walker resolving a dotted string or `readonly string[]` path across both to-one and to-many relations to the terminal `FieldEntry`.
- **relationTarget / relationTargetOf**: Runtime helpers returning the target model name (`string | null`) of a relation path or single `FieldEntry`.
- **relationsOf**: Lists every `kind: 'object'` field on a model as `RelationInfo[]` with collapsed foreign keys.
- **relationForeignKey**: Collapses a `RelationField`'s `fromFields`/`toFields` into a lookup `Identifier` (`string` or `{ [referencedField]: localField }`), or `null` for back-relations.
- **columnsOf / pickColumns**: Lists a model's scalar and enum field names in map order, or filters a row object down to only those column keys (stripping included relations).
- **uniqueKeysOf**: Returns every unique key of a model as `string[][]`: field-level `@id`/`@unique` keys first, then `@@id`/`@@unique` indexes, never splitting a compound `@@id` into fake single-field keys.
- **Verb catalog**: `@inixiative/field-map/docs/VERBS.md`, enforced by `test/verbs.test.ts`: every exported function must be listed, no public `get*` names, and no direct `.models[k]` / `.fields[k]` / `.enums[k]` reads outside `src/own.ts`.

## 1. What this Warden covers

This Warden owns all runtime reading, walking, relation inspection, column projection, and unique-key extraction over a `FieldMap` (`src/own.ts`, `src/walk.ts`, `src/relations.ts`, `src/columns.ts`, `src/uniqueKeys.ts`), plus the package-wide verb and own-property invariants enforced by `test/verbs.test.ts`.

**When NOT to speak:**
- Do NOT speak for `FieldMap` / `FieldEntry` type definitions, `DbIdentifier`/`DbValue` brands (`tableName`, `columnName`, `storedValue`), field-kind guards (`hasColumn`, `isScalarField`, `isEnumField`), or `parseTagClasses` — defer to `schema-shape-and-identifiers`.
- Do NOT speak for compile-time path types (`ScalarPath`, `RelationPath`, `ModelNameOf`, `RelationPathTarget`, `IsToMany`) or the type budget — defer to `compile-time-paths`.
- Do NOT speak for Prisma v6/v7 readers, `finishPrismaRead`, `fieldMapModuleSource`, or the CLI — defer to `prisma-readers-and-codegen`.
- Do NOT speak for `fieldMapFromJsonSchema` — defer to `json-schema-conversion`.

## 2. The domain

### How the readers relate

Every runtime helper sits on top of `src/own.ts`. Never index `map.models[name]`, `model.fields[name]`, or `map.enums[name]` directly in `field-map` (and consumers should avoid it too): user-controlled or schema-supplied names like `toString` or `constructor` silently hit `Object.prototype`.

`modelOf` and `fieldOf` are intentionally typed against a structural constraint `ModelsOf = { readonly models: { readonly [model: string]: { readonly fields: object } } }`, so the same readers work on both `FieldMap` and extended consumer maps (like `@inixiative/json-rules` stitched/projected maps). Over a literal `typeof prismaMap` (which has no index signature), `modelOf` returns the union of that map's model entries and `fieldOf` returns the union of their fields — never `{}`.

Notice the deliberate difference between **runtime** `fieldAtPath` and **compile-time** `ScalarPath`:
- Runtime `fieldAtPath(map, model, path)` walks through **both to-one and to-many** relations and returns `undefined` if you walk past any column (including a `Json` column, whose sub-keys are undeclared).
- Compile-time `ScalarPath` (`compile-time-paths`) walks ONLY through to-one relations and allows open sub-paths into `Json` columns.

### Sibling comparison: Lookup & traversal helpers

| Member | Input | On missing / invalid | Walks to-many? | Use when | Not when |
| --- | --- | --- | --- | --- | --- |
| `own(record, key)` | Any record + key | `undefined` | n/a | Reading any key from a plain record safely | You want to initialize-on-miss (use `ownEntry`) |
| `ownEntry(record, key, make)` | Mutable record + key + factory | Calls `make()` and sets key | n/a | Grouping/accumulating into a mutable map safely | Read-only lookup (use `own`) |
| `modelOf(map, model)` | `FieldMap` (or extended) + model | `undefined` | n/a | Looking up a `ModelEntry` safely | You want an error thrown if missing |
| `fieldOf(map, model, field)` | `FieldMap` (or extended) + model + single field | `undefined` | n/a | Looking up a direct field (no dots) | Path may contain dots (use `fieldAtPath`) |
| `fieldAtPath(map, model, path)` | `FieldMap`, model, `string \| readonly string[]` | `undefined` | Yes | Resolving a dotted or segmented path to its terminal `FieldEntry` | Checking inside a `Json` column (returns `undefined` past any column) |
| `relationTargetOf(entry)` | Single `FieldEntry` | `null` (for columns) | Yes | Getting the target model name of an already-fetched `FieldEntry` | Starting from a path string (use `relationTarget`) |
| `relationTarget(map, model, path)` | `FieldMap`, model, `string \| readonly string[]` | `null` | Yes | Getting the target model name at the end of a relation path | You need the full `RelationField` entry (use `fieldAtPath`) |

### Sibling comparison: Model-level collection helpers (all throw on unknown model)

| Member | Returns | Throws on missing model? | Use when | Not when |
| --- | --- | --- | --- | --- |
| `relationsOf(map, model)` | `RelationInfo[]` | Yes | Enumerating all relations on a model with collapsed FKs | You only need one field's target (use `relationTargetOf` / `fieldOf`) |
| `relationForeignKey(field)` | `Identifier \| null` | No (takes `RelationField`) | Collapsing one relation's `fromFields`/`toFields` into a lookup key | Listing all relations of a model (use `relationsOf`) |
| `columnsOf(map, model)` | `string[]` | Yes | Getting scalar + enum field names in map order | Checking one `FieldEntry` (use `hasColumn`) |
| `pickColumns(map, model, row)` | `Partial<T>` | Yes | Stripping included relations / extra keys from a fetched row | Only needing column names (use `columnsOf`) |
| `uniqueKeysOf(map, model)` | `string[][]` | Yes | Getting every single-field and compound unique/PK constraint (e.g. factory contract tests) | Listing plain non-unique `@@index` or `@@fulltext` (read `model.indexes`) |

### Errors thrown

- `relationsOf(map, modelName)`, `columnsOf(map, modelName)`, `pickColumns(map, modelName, row)`, and `uniqueKeysOf(map, modelName)` all throw `new Error(`Model ${modelName} not found in the field map`)` when `modelOf(map, modelName)` is `undefined`.
- `own`, `modelOf`, `fieldOf`, `fieldAtPath` never throw — they return `undefined`.
- `relationTarget`, `relationTargetOf`, `relationForeignKey` never throw — they return `null`.

## 3. Everything that exists here, by class

### Class own-property-reads

- **own** `src/own.ts#own` [primitive] Own-property read on any record; `Object.prototype` names read as `undefined` | Say: "safe record property lookup", "read key without prototype pollution" | Use: `const val = own(record, key);` | Reach: `import { own } from '@inixiative/field-map'`
- **ownEntry** `src/own.ts#ownEntry` [primitive] Own-property get-or-create on a mutable record; creates via `make()` when not an own property | Say: "get or create record entry safely", "safe map initialization" | Use: `const list = ownEntry(grouped, model, () => []);` | Reach: `import { ownEntry } from '@inixiative/field-map'`
- **modelOf** `src/own.ts#modelOf` [primitive] Reads a model entry from a `FieldMap` (or extended map) by own property, preserving literal union types | Say: "look up model in field map", "safe model lookup" | Use: `const user = modelOf(prismaMap, 'User');` | Reach: `import { modelOf } from '@inixiative/field-map'`
- **fieldOf** `src/own.ts#fieldOf` [primitive] Reads a single field entry from a model in a `FieldMap` (or extended map) by own property | Say: "look up field on model", "safe field lookup" | Use: `const email = fieldOf(prismaMap, 'User', 'email');` | Reach: `import { fieldOf } from '@inixiative/field-map'`

### Class path-traversal

- **fieldAtPath** `src/walk.ts#fieldAtPath` [primitive] Walks a dotted string or segment array through to-one and to-many relations to the ending `FieldEntry | undefined` | Say: "resolve dotted field path at runtime", "walk relation path to field" | Use: `const field = fieldAtPath(prismaMap, 'OrganizationUser', 'organization.name');` | Reach: `import { fieldAtPath } from '@inixiative/field-map'`
- **relationTarget** `src/walk.ts#relationTarget` [primitive] Returns the target model name a dotted/segmented relation path leads to, or `null` | Say: "find target model of relation path", "resolve model across relation chain" | Use: `const target = relationTarget(prismaMap, 'OrganizationUser', 'user.organizationUsers');` | Reach: `import { relationTarget } from '@inixiative/field-map'`
- **relationTargetOf** `src/walk.ts#relationTargetOf` [primitive] Returns `entry.type` when `entry.kind === 'object'`, else `null` | Say: "target model of a single relation field", "get target model from FieldEntry" | Use: `const target = relationTargetOf(entry);` | Reach: `import { relationTargetOf } from '@inixiative/field-map'`

### Class relations-and-foreign-keys

- **relationsOf** `src/relations.ts#relationsOf` [primitive] Lists all relation fields of a model as `RelationInfo[]` with collapsed `foreignKey` | Say: "list model relations", "get relations for traversal" | Use: `const rels = relationsOf(prismaMap, 'Inquiry');` | Reach: `import { relationsOf } from '@inixiative/field-map'`
- **relationForeignKey** `src/relations.ts#relationForeignKey` [primitive] Collapses a `RelationField`'s `fromFields`/`toFields` into a lookup `Identifier | null` | Say: "collapse relation foreign key", "get FK mapping for relation" | Use: `const fk = relationForeignKey(relField);` | Reach: `import { relationForeignKey } from '@inixiative/field-map'`

### Class columns-and-keys

- **columnsOf** `src/columns.ts#columnsOf` [primitive] Returns a model's scalar and enum field names in map order (excludes relations) | Say: "list column names of a model", "get scalar and enum fields" | Use: `const cols = columnsOf(prismaMap, 'User');` | Reach: `import { columnsOf } from '@inixiative/field-map'`
- **pickColumns** `src/columns.ts#pickColumns` [primitive] Returns a shallow copy of `row` containing only keys that are columns of `modelName` | Say: "strip included relations from row", "keep only model columns on record" | Use: `const plain = pickColumns(prismaMap, 'User', userWithRelations);` | Reach: `import { pickColumns } from '@inixiative/field-map'`
- **uniqueKeysOf** `src/uniqueKeys.ts#uniqueKeysOf` [primitive] Returns every unique key of a model as `string[][]` (single-field `@id`/`@unique`, then compound `@@id`/`@@unique`) | Say: "list unique keys of a model", "get @id, @unique, @@id, @@unique field sets" | Use: `const keys = uniqueKeysOf(prismaMap, 'Account');` | Reach: `import { uniqueKeysOf } from '@inixiative/field-map'`

## 4. The specifics, in full

### `relationForeignKey` Collapsing Rules (`src/relations.ts`)

Given `fromFields = field.fromFields ?? []` and `toFields = field.toFields ?? []`:
1. If `fromFields.length === 0` or `fromFields.length !== toFields.length` → `null` (back-relations and malformed/mismatched pairs).
2. If `fromFields.length === 1 && fromFields[0] === toFields[0]` → bare `string` (`fromFields[0]`).
3. Otherwise (different names like `authorId -> id`, or composite FKs) → `{ [referencedField]: localField }` (note key/value order: **referenced target field is the key**, **local FK column is the value**, e.g. `{ id: 'authorId' }`).

### `relationsOf` Defaults (`src/relations.ts`)

For each `kind === 'object'` entry in `model.fields`:
- `field`: the field's key on the model (formerly misnamed `relationName` in retired `prisma-map`).
- `targetModel`: `entry.type`.
- `isList`: `entry.isList ?? false`.
- `isRequired`: `entry.isRequired ?? false`.
- `foreignKey`: `relationForeignKey(entry)`.
- `annotations`: included only when `entry.annotations` is truthy.

### `uniqueKeysOf` Ordering & Compound `@@id` Rule (`src/uniqueKeys.ts`)

1. Collects `indexKeys` from `model.indexes ?? []` where `index.kind === 'unique' || index.kind === 'id'` (plain `'index'` and `'fulltext'` are excluded), copying each `[...index.fields]` in declared index order.
2. Builds `compoundIdFields` from all fields appearing in any `index.kind === 'id'` entry.
3. Collects `fieldKeys` from `Object.entries(model.fields)` where `field.kind !== 'object'` and either:
   - `field.isUnique` is true (scalar or enum `@unique`), OR
   - `field.kind === 'scalar' && field.isId && !compoundIdFields.has(name)` (standalone `@id`, NOT a member of a compound `@@id`).
4. Returns `[...fieldKeys, ...indexKeys]` (one-field keys in map order first, then compound `@@id`/`@@unique` keys).

Why: Prisma marks every member column of a compound `@@id([userId, orgId])` with `isId: true`, even though `userId` alone is NOT unique. Reading `isId` field-by-field gets that wrong; `uniqueKeysOf` emits `[['userId', 'orgId']]` only.

### `fieldAtPath` Edge Cases (`src/walk.ts`)

- Accepts `path: string | readonly string[]`; strings split on `'.'`.
- Empty array `[]` returns `undefined`.
- Empty string `''` splits to `['']` and looks up field `''` (returns `undefined` unless declared).
- Stops and returns `undefined` if any intermediate segment is not a `kind: 'object'` relation (including `Json` scalar columns) OR if the target model does not exist in `map.models`.
- Uses `fieldOf` and `modelOf` at every hop, so `'toString'` or `'organization.constructor'` returns `undefined`.

### Package Invariants Enforced by `test/verbs.test.ts`

1. **Verb catalog completeness:** Every exported function of BOTH `@inixiative/field-map` (`src/index.ts`) and `@inixiative/field-map/prisma` (`src/prisma/index.ts`) MUST be documented in `@inixiative/field-map/docs/VERBS.md` inside backticks.
2. **No direct map indexing outside `src/own.ts`:** Regex `/\.(models|fields|enums)\[[^\]]+\](?!\s*=[^=])/` fails the test if found in any `src/**/*.ts` file other than `src/own.ts`.
3. **No `get*` public names:** Regex `/^get[A-Z]/` must match zero exports of either entry point (noun phrases like `relationsOf`, `columnsOf`, `uniqueKeysOf`, `modelOf` are used instead; `R-2026-11-17-07`).


---

### Compile-time path types & budget

**Routing:** Is this about ModelNameOf, FieldNameOf, ScalarFieldNameOf, RelationFieldNameOf, RelationTargetOf, RelationPathTarget, IsToMany, ScalarPath, RelationPath, typeBudget.ts, tsconfig.check.json, or paths.test-d.ts? Jobs: typing model names, scalar/enum field names, relation names, dotted value paths through to-one relations and Json columns, dotted relation paths for array/aggregate rules, resolving the target model of a relation path at compile time, widening gracefully to string on non-literal FieldMap, or staying within the 400,000 TypeScript instantiation budget.

## Glossary

- **Literal map**: A generated map declared `as const satisfies FieldMap` whose `keyof M['models']` is a finite union of string literals (not `string`), enabling compile-time path checking.
- **Wide map fallback**: When `M` is typed only as `FieldMap` (`string extends keyof M['models']`), every exported path/name type evaluates to `string` so generic callers need no special-casing.
- **ModelNameOf<M>**: Union of all model name literals in `M` (or `string` for a wide `FieldMap`).
- **FieldNameOf<M, Model>**: Union of all field name literals (scalar, enum, and relation) on `Model`.
- **ScalarFieldNameOf<M, Model>**: Union of value-holding field names on `Model` — BOTH `kind: 'scalar'` AND `kind: 'enum'` (excludes `kind: 'object'`).
- **RelationFieldNameOf<M, Model>**: Union of `kind: 'object'` field names on `Model`.
- **RelationTargetOf<M, Model, Field>**: Type-level twin of `relationTargetOf`; evaluates to the target model literal of `Field` on `Model`, or `never` for non-relations.
- **RelationPathTarget<M, Model, Path>**: Recursively resolves a dotted relation path `'a.b.c'` to its final target model name literal.
- **IsToMany<Entry>**: Evaluates to `true` iff `Entry extends { kind: 'object'; isList: true }`, else `false`.
- **ScalarPath<M, Model, Depth = 3>**: All valid dotted paths from `Model` to a single-row value: direct scalar/enum fields, `${jsonField}.${string}` into `Json` columns, and traversal through to-one relations up to `Depth` hops; NEVER traverses a to-many relation.
- **RelationPath<M, Model, Depth = 3>**: All valid dotted paths from `Model` to a relation (to-one or to-many), traversing only through to-one relations up to `Depth` hops; stops at any to-many relation.
- **Type budget**: Automated check in `@inixiative/field-map/scripts/typeBudget.ts` enforcing `Instantiations <= 400_000` when `tsc --noEmit -p tsconfig.check.json --extendedDiagnostics` compiles `test/types/paths.test-d.ts` against the 35-model fixture map.

## 1. What this Warden covers

This Warden owns all compile-time schema-path utility types in `src/paths.ts`, their compile-time test suite (`test/types/paths.test-d.ts`), and the TypeScript instantiation budget gate (`@inixiative/field-map/scripts/typeBudget.ts`, `tsconfig.check.json`). Use it when typing rule builders, query APIs, lenses, or model/field parameters against a generated `as const satisfies FieldMap` type, or when editing `src/paths.ts` without blowing up compiler performance.

**When NOT to speak:**
- Do NOT speak for runtime path walking (`fieldAtPath`, `relationTarget`, `relationTargetOf`) or own-property lookups (`modelOf`, `fieldOf`) — defer to `map-reading-and-traversal`.
- Do NOT speak for the underlying `FieldMap` / `ScalarField` / `EnumField` / `RelationField` types, `DbIdentifier` brands, or `parseTagClasses` — defer to `schema-shape-and-identifiers`.
- Do NOT speak for generating the `as const satisfies FieldMap` TypeScript file via `fieldMapModuleSource` or `field-map generate` — defer to `prisma-readers-and-codegen`.
- Do NOT speak for `fieldMapFromJsonSchema` (which produces a runtime `FieldMap`, not a literal type) — defer to `json-schema-conversion`.

## 2. The domain

### How compile-time path checking works

When a project generates its map with `field-map generate` (or `fieldMapModuleSource`), it exports `export const prismaMap = { ... } as const satisfies FieldMap; export type PrismaMap = typeof prismaMap;`. Passing `PrismaMap` as type parameter `M` into the types in `src/paths.ts` checks model names, field names, and dotted paths at edit time.

Every type checks `Literal<keyof M['models']>` (`string extends K ? false : true`) first. If the caller only has a plain `FieldMap` (e.g. from `fieldMapFromJsonSchema` or a generic helper without a type parameter), every type degrades cleanly to `string`.

Depth is bounded by a fixed tuple `type Prev = [never, 0, 1, 2, 3, 4, 5, 6, 7]` with default `Depth = 3` (so max supported explicit depth is `7`). This prevents infinite recursion on self-referential or cyclic models (`User -> organizationUsers -> user`) and keeps TypeScript instantiation counts under the 400k budget on a 35-model schema.

### Sibling comparison: Choosing the right compile-time type

| Member | Accepts | Traverses | Use when | Not when |
| --- | --- | --- | --- | --- |
| `ModelNameOf<M>` | Map `M` | None | Typing a model-name parameter | Typing fields or dotted paths |
| `FieldNameOf<M, Model>` | Map + model | None (direct fields only) | Any direct field (column OR relation) | Excluding relations or excluding columns |
| `ScalarFieldNameOf<M, Model>` | Map + model | None (direct columns only) | Direct value-holding fields (both `scalar` AND `enum`) | Allowing dotted to-one paths (use `ScalarPath`) or relations |
| `RelationFieldNameOf<M, Model>` | Map + model | None (direct relations only) | Direct relation field name on `Model` | Allowing nested relation paths like `organization.tokens` (use `RelationPath`) |
| `ScalarPath<M, Model, Depth>` | Map + model + depth (default 3) | To-one relations + open `Json` sub-paths | Typing a field-rule path (reads a single value per row) | Naming a relation for array/aggregate rules (use `RelationPath`) or passing through to-many |
| `RelationPath<M, Model, Depth>` | Map + model + depth (default 3) | To-one relations; ends on to-one OR to-many | Typing a relation/array/aggregate rule target path | Naming a scalar/enum leaf column (use `ScalarPath`) |
| `RelationTargetOf<M, Model, Field>` | Map + model + single field | One relation hop | Computing the target model type of one relation field | Multi-hop dotted path (use `RelationPathTarget`) |
| `RelationPathTarget<M, Model, Path>` | Map + model + dotted path | Every hop in `Path` | Computing the final model type at the end of a `RelationPath` | Single hop where `RelationTargetOf` suffices |
| `IsToMany<Entry>` | Single `FieldEntry` type | None | Branching on list vs singular relation at the type level | Runtime check (use `entry.kind === 'object' && !!entry.isList`) |
| Plain `string` | Any | n/a | Map is only known as wide `FieldMap` (these types widen to `string` automatically) | You have `typeof prismaMap` and want compile-time typo catching |

## 3. Everything that exists here, by class

### Class name-types

- **ModelNameOf** `src/paths.ts#ModelNameOf` [type] Union of model name literals in literal map `M`, else `string` | Say: "type of valid model names", "extract model names from PrismaMap" | Use: `const m: ModelNameOf<PrismaMap> = 'OrganizationUser';` | Reach: `import type { ModelNameOf } from '@inixiative/field-map'`
- **FieldNameOf** `src/paths.ts#FieldNameOf` [type] Union of all direct field names (scalar, enum, relation) of `Model` in `M`, else `string` | Say: "all field names of a model", "type any field on Model" | Use: `const f: FieldNameOf<PrismaMap, 'OrganizationUser'> = 'organizationId';` | Reach: `import type { FieldNameOf } from '@inixiative/field-map'`
- **ScalarFieldNameOf** `src/paths.ts#ScalarFieldNameOf` [type] Union of direct value-holding field names (`kind: 'scalar' | 'enum'`) of `Model`, else `string` | Say: "scalar and enum field names of a model", "non-relation column names type" | Use: `const s: ScalarFieldNameOf<PrismaMap, 'OrganizationUser'> = 'role';` | Reach: `import type { ScalarFieldNameOf } from '@inixiative/field-map'`
- **RelationFieldNameOf** `src/paths.ts#RelationFieldNameOf` [type] Union of direct relation field names (`kind: 'object'`) of `Model`, else `string` | Say: "relation field names of a model", "object field names type" | Use: `const r: RelationFieldNameOf<PrismaMap, 'OrganizationUser'> = 'tokens';` | Reach: `import type { RelationFieldNameOf } from '@inixiative/field-map'`

### Class path-types

- **ScalarPath** `src/paths.ts#ScalarPath` [type] Dotted paths from `Model` to a scalar/enum value via to-one relations (up to `Depth = 3`) or into `Json` columns (`${F}.${string}`); never passes to-many | Say: "typed field path", "dotted scalar path for json-rules" | Use: `const p: ScalarPath<PrismaMap, 'OrganizationUser'> = 'organization.name';` | Reach: `import type { ScalarPath } from '@inixiative/field-map'`
- **RelationPath** `src/paths.ts#RelationPath` [type] Dotted paths from `Model` to a relation (to-one or to-many) via to-one relations (up to `Depth = 3`) | Say: "typed relation path", "dotted path for array or aggregate rule" | Use: `const p: RelationPath<PrismaMap, 'OrganizationUser'> = 'organization.tokens';` | Reach: `import type { RelationPath } from '@inixiative/field-map'`
- **RelationTargetOf** `src/paths.ts#RelationTargetOf` [type] Target model name literal of one relation field on `Model` (`never` if not a relation; `string` on wide `FieldMap`) | Say: "type-level target model of relation field", "type twin of relationTargetOf" | Use: `type Target = RelationTargetOf<PrismaMap, 'OrganizationUser', 'organization'>; // 'Organization'` | Reach: `import type { RelationTargetOf } from '@inixiative/field-map'`
- **RelationPathTarget** `src/paths.ts#RelationPathTarget` [type] Target model name literal reached at the end of a dotted relation path | Say: "resolve target model of dotted relation path at compile time" | Use: `type Target = RelationPathTarget<PrismaMap, 'OrganizationUser', 'user.organizationUsers'>;` | Reach: `import type { RelationPathTarget } from '@inixiative/field-map'`
- **IsToMany** `src/paths.ts#IsToMany` [type] Conditional boolean type: `true` iff `Entry extends { kind: 'object'; isList: true }`, else `false` | Say: "check if relation entry is to-many at type level", "is list relation type" | Use: `type Many = IsToMany<PrismaMap['models']['User']['fields']['posts']>;` | Reach: `import type { IsToMany } from '@inixiative/field-map'`

## 4. The specifics, in full

### Exact Path Expansion Semantics (`src/paths.ts`)

- **`Prev` tuple:** `type Prev = [never, 0, 1, 2, 3, 4, 5, 6, 7];` — passing `Depth = 0` emits direct fields only (no relation hops); default `Depth = 3` allows up to 3 relation hops. Maximum valid `Depth` is `7`.
- **`ScalarPathAt<M, Model, Depth>` rules per field `F`:**
  1. `{ kind: 'scalar'; type: 'Json' }` → `F | `${F}.${string}`` (both the Json column itself and any arbitrary sub-path like `'changes.anything.deep'`).
  2. `{ kind: 'scalar' | 'enum' }` → `F`.
  3. `{ kind: 'object'; isList: true }` → `never` (a to-many relation yields no single row, so `'tokens.name'` is a compile error).
  4. `[Depth] extends [0]` → `never` (stops recursing through to-one relations).
  5. `{ kind: 'object'; type: infer Target extends string }` → ``${F}.${ScalarPathAt<M, Target, Prev[Depth]>}`` (bare to-one relation name like `'organization'` is NOT a `ScalarPath`; it must end on a value).
- **`RelationPathAt<M, Model, Depth>` rules per field `F`:**
  1. `{ kind: 'object'; isList: true }` → `F` (valid leaf, does NOT recurse past to-many).
  2. `{ kind: 'object'; type: infer Target extends string }` → `F | ([Depth] extends [0] ? never : `${F}.${RelationPathAt<M, Target, Prev[Depth]>}`)` (both the to-one relation itself and any relation reachable through it).
  3. Scalars and enums → `never`.
- **`RelationPathTarget<M, Model, Path>`:** Splits on ``${infer Head}.${infer Rest}`` recursively using `RelationTargetOf<M, Model, Head>`. Note: does NOT reject to-many hops in `Path` if the caller passes a custom path string (matches runtime `relationTarget`).

### Type Budget & Verification (`@inixiative/field-map/scripts/typeBudget.ts`)

- `bun run typecheck` executes `bun scripts/typeBudget.ts` (NOT bare `tsc`).
- Runs `bunx tsc --noEmit -p tsconfig.check.json --extendedDiagnostics` and parses `Instantiations: <N>`.
- Hard cap: `BUDGET = 400_000`. Exits non-zero if `tsc` fails, instantiations are non-numeric, or `instantiations > 400_000`.
- Tested against `test/fixtures/templateMap.ts` (a real 35-model generated map) in `test/types/paths.test-d.ts`.

### 4b. Code entries

- **ActorModel** `packages/db/src/schemaMap.ts#ActorModel` export const ActorModel = { User: 'User', Token: 'Token' } as const;
- **actorMap** `packages/db/src/schemaMap.ts#actorMap` const actorMap: FieldMap = {
- **schemaMapWithoutPermissions** `packages/db/src/schemaMap.ts#schemaMapWithoutPermissions` why: who is acting is given with each check, so every model of `db` reaches each actor model over a bridge with no join
