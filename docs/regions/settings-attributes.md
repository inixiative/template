<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Settings, Attributes & ProjectIntegrations: Warden knowledge (template)

**Routing:** Is this about Settings, the Attribute model capability, Setting Trees, or ProjectIntegration (FEAT-026, #320, #337, #338): ATTRIBUTE_MODELS, AttributeModelConfig, resolveAttributeTarget, validateAttributeModels, unpackAttributeValue / decodeAttributeValue / packAttributeValue / encodeAttributeColumns / buildAttributeUpsertData, AttributeValidationError, attributeWhereEquals / attributeWhereIn / attributeWhereRange / attributeWhereMultiSelectContains* / attributeOrderBy, registerAttributeValidationHook, Setting model (8 SettingResourceModel targets), SETTING_TREES, settingAt / settingsIn / settingChildrenFor / settingResourceKindsOf / SettingKeyOf, fetchSettingDefinitionForRow, settingResourcePermission, GET /setting/info, readResourceSettings / upsertResourceSettings, assembleResourceSettings / diffSettingDrafts, SettingTreeView / SettingField / SettingsPage / useSettingInfo / useSettingCatalog, or ProjectIntegration / ProjectIntegrationResource / projectIntegrationOwner / ProjectIntegrationsSection / ProjectsPage / ProjectDetailPage? Jobs: adding a setting to a resource tree, validating or querying 5-column typed attributes, reading or batch-saving settings, linking an integration to a project, or rendering settings UI.

## Glossary

**Attribute model capability**
Narrow Layer 1 values-table capability (`packages/db/src/lib/attributes/`) giving registered Prisma models 5 typed value columns (`valueBoolean`, `valueText`, `valueNumber`, `valueDate`, `valueJson` with GIN index), codecs, Prisma operators, schema/index validators, and write-time invariant hook.

**ATTRIBUTE_MODELS**
Registry (`packages/db/src/lib/attributes/registry.ts`) declaring models using the Attribute capability (`setting` is first), with `locatorField`, `resolveDefinition`, and `fetchDefinitionForRow`.

**AttributeValidationError**
Error thrown directly (`packages/shared/src/attributes/`, mapped to HTTP 422 in `errorHandlerMiddleware`) when an attribute value fails type, `options`, `conditions`, or unknown-key validation.

**Setting**
Prisma model (`packages/db/prisma/schema/setting.prisma`) with dual polymorphism across 8 `SettingResourceModel` targets (`User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`, `Project`, `Integration`, `ProjectIntegration`) and per-arm partial unique indexes on `(resource, key)`.

**SETTING_TREES**
Plain-data declaration (`packages/shared/src/settings/trees.ts`) holding one setting tree per resource model, with `__name` metadata (`__read`, `__manage`, `__label`), `field:value` kind branches (e.g. `provider:chorus`), and typed leaves (`boolean`, `text`, `number`, `date`, `multiSelect`; no `json` settings).

**settingAt / settingsIn / settingChildrenFor**
Pure tree traversal helpers (`packages/shared/src/settings/`) resolving a key's definition and nearest `__read`/`__manage`, listing all settings for a resource's kinds in declaration order, and merging kind branches.

**SettingKeyOf<Model>**
Compile-time union of valid setting key paths derived from `SETTING_TREES[Model]`.

**fetchSettingDefinitionForRow**
Write-time definition lookup (`packages/db/src/lib/settings/fetchSettingDefinitionForRow.ts`) resolving a row's resource kinds and refusing unknown keys via `AttributeValidationError` (422).

**settingResourcePermission**
ReBAC builder (`packages/permissions/src/rebac/settingResourcePermission.ts`) deriving `db:Setting` `read` and `manage` rules per key from `SETTING_TREES`.

**readResourceSettings / upsertResourceSettings**
API services powering parent-scoped `GET /{resource}/settings` (cached via `fetchThroughCache` on `cacheKey('setting', { resourceModel, resourceId })`) and atomic batch `PATCH /{resource}/settings` (sorted keys, `db.findForUpdate(..., { upserting: true })` inside `db.txn`).

**assembleResourceSettings / diffSettingDrafts**
Client-side assembly helpers (`packages/shared/src/settings/assemble.ts`) joining `/setting/info` trees with raw `Setting[]` rows and computing minimal dirty batch `PATCH` payloads.

**SettingTreeView / SettingField**
Reusable UI components (`packages/ui/src/components/settings/`) rendering a resource's setting tree (or a `path` sub-branch) with per-leaf permission checks, inline condition errors, dirty-diff save, and per-row reset (`DELETE /setting/:id`).

**ProjectIntegration**
Prisma model linking a `Project` to an `Integration` within the same tenant boundary (`projectIntegrationOwner` hook), upserting on `(projectId, integrationId)` (re-linking revives with its children), and tombstoned on cross-org `transferSpace`.

## 1. What this Warden covers

The reusable 5-column typed **Attribute** model capability (`packages/db/src/lib/attributes/`, `packages/shared/src/attributes/`), the **Setting** primitive and **Setting Trees** (`SETTING_TREES`, `GET /setting/info`, parent-scoped `GET`/`PATCH` settings, `SettingTreeView`/`SettingField`), and **ProjectIntegration** linking projects to integrations with per-link settings.

### When NOT to speak
- Integration provider catalog (`@inixiative/integrations`), `Integration.configuration`, `INTEGRATION_ONE_PER`, or `IntegrationResource` status transitions -> `adapters-integrations` (and `lib-transitions`).
- General ReBAC engine or `tenantPermissionRules` -> `permissions-rebac`.
- General master-data preloader mechanics (`MASTER_DATA_ENTRIES`, `/v1/batch`) -> `batch` / `frontend-store`.
- General Prisma capability registries directory -> `data-modeling` / `mutation-hooks`.

## 2. The domain

Settings do **not** cascade automatically: each setting is a value on a specific resource, defined in `SETTING_TREES`; any reader wanting fallback across link -> integration -> default implements that explicitly. Setting values are stored in `Setting` via the Narrow Layer 1 Attribute capability (typed scalar columns + GIN-indexed `valueJson`, never a stringified JSON blob), validated identically on server and client through `validateAttributeValue`.

### Sibling comparison: where configuration lives

| Member | Use when | Not when |
|---|---|---|
| **`Setting` + `SETTING_TREES`** | Per-resource user/org/space/project/integration/link preferences & limits with per-leaf `__read`/`__manage`, defaults, options, json-rules conditions, and generated UI (`SettingTreeView`) | Provider-defined connection/setup payload validated against `@inixiative/integrations` (use `Integration.configuration`) |
| **`Integration.configuration`** | Provider-specific integration setup schema validated by `validateIntegrationConfiguration` against `@inixiative/integrations` | General typed preferences/overrides on resources or `ProjectIntegration` links (use `Setting`) |
| **Custom `ATTRIBUTE_MODELS` table** | A new feature needs a dedicated EAV values table with typed columns, GIN multiSelect queries, and optional DB-backed definitions | Standard resource settings (use `Setting` and add a branch in `SETTING_TREES`) |
| **Plain Prisma column** | Core domain invariant queried in joins/ReBAC/indexes on every request (e.g. `Project.readAccess`) | Optional/extensible settings with defaults and per-leaf UI |

### Errors & refusals
- `AttributeValidationError` (HTTP 422): wrong value type, value not in `options`, failing json-rules `conditions`, `Prisma.JsonNull`, or setting key not held by the resource's tree/kinds.
- `403` on batch `PATCH`: caller lacks the leaf's `__manage` permission on the parent resource (unknown keys return 422, not 403).
- `422` on batch `PATCH`: empty array or duplicate keys in the batch payload.

## 3. Everything that exists here, by class

### Class `attributes-capability`
- **ATTRIBUTE_MODELS / isAttributeModel / attributeModelConfig / attributeFieldsByModel** `packages/db/src/lib/attributes/registry.ts` [primitive] Flat registry of Prisma models using the 5-column typed Attribute contract | Say: "register a model with typed attribute columns" | Use: `isAttributeModel('setting')` | Reach: `import { ATTRIBUTE_MODELS, isAttributeModel } from '@template/db/lib/attributes/registry'`
- **resolveAttributeTarget / attributeModelViolations / validateAttributeModels** `packages/db/src/lib/attributes/` [helper] Shared target resolver and DMMF/schema/GIN index validator | Say: "validate attribute columns and GIN index" | Use: `validateAttributeModels()` | Reach: `import { resolveAttributeTarget } from '@template/db/lib/attributes/resolveAttributeTarget'`
- **unpackAttributeValue / decodeStoredAttributeValue / decodeAttributeValue / packAttributeValue / encodeAttributeColumns / buildAttributeUpsertData / validateAttributeWrite** `packages/db/src/lib/attributes/` [primitive] Typed value encode/decode/validation codecs (canonical sorted `multiSelect`, clears sibling columns with `Prisma.DbNull`) | Say: "encode or decode a typed attribute row" | Use: `encodeAttributeColumns('setting', key, value)` | Reach: `packages/db/src/lib/attributes/writing/`
- **attributeWhereEquals / attributeWhereIn / attributeWhereRange / attributeWhereMultiSelectContains / attributeWhereMultiSelectContainsAll / attributeWhereMultiSelectContainsAny / attributeOrderBy** `packages/db/src/lib/attributes/operators/` [primitive] Typed Prisma query operators using scalar and GIN indexes | Say: "query settings or attributes by value", "filter multiSelect attribute with GIN" | Use: `attributeWhereEquals('setting', 'general.defaultTimezone', 'UTC')` | Reach: `packages/db/src/lib/attributes/operators/`
- **registerAttributeValidationHook** `packages/db/src/lib/attributes/hook.ts` [pattern] Write-time DB hook validating writes, canonicalizing `multiSelect`, normalizing dates, skipping tombstone-only updates/revives | Say: "enforce attribute validation on DB writes" | Use: registered at API boot | Reach: `packages/db/src/lib/attributes/hook.ts`
- **AttributeValidationError / ATTRIBUTE_VALUE_TYPES / validateAttributeValue / parseAttributeValue** `packages/shared/src/attributes/` [error] Browser-safe attribute protocol and validation error (HTTP 422) | Say: "validate a setting value on client and server" | Use: `validateAttributeValue(def, value)` | Reach: `import { AttributeValidationError, validateAttributeValue } from '@template/shared/attributes'`

### Class `settings-trees`
- **SETTING_TREES / settingAt / settingsIn / settingChildrenFor / settingResourceKindsOf / SettingKeyOf** `packages/shared/src/settings/` [primitive] One setting tree per resource model with `__read`/`__manage`/`__label` metadata and `field:value` kind branches | Say: "define a new setting", "look up setting definition and permissions" | Use: `settingAt(SETTING_TREES.Project, 'general.defaultTimezone', {})` | Reach: `import { SETTING_TREES, settingAt, settingsIn } from '@template/shared/settings'`
- **fetchSettingDefinitionForRow / settingResourcePermission** `packages/db/src/lib/settings/fetchSettingDefinitionForRow.ts` [helper] Server-side kind lookup and per-key ReBAC permission builder | Say: "check setting permission per key" | Use: wired in `schemaMap['db:Setting']` | Reach: `import { settingResourcePermission } from '@template/permissions/rebac/settingResourcePermission'`
- **readResourceSettings / upsertResourceSettings** `apps/api/src/modules/setting/services/` [primitive] Cached parent-scoped raw `GET` and atomic locked batch `PATCH` for resource settings | Say: "read or batch-update settings for a project or org" | Use: `await upsertResourceSettings(c, target, updates)` | Reach: `apps/api/src/modules/setting/services/`
- **assembleResourceSettings / diffSettingDrafts** `packages/shared/src/settings/assemble.ts` [helper] Join `/setting/info` trees with raw `Setting[]` rows and compute minimal dirty `PATCH` payload | Say: "assemble settings with defaults for UI", "diff edited settings" | Use: `diffSettingDrafts(assembled, drafts)` | Reach: `import { assembleResourceSettings, diffSettingDrafts } from '@template/shared/settings'`
- **SettingTreeView / SettingField / SettingsPage / useSettingInfo / useSettingCatalog / settingContextQueries / settingQueriesForTarget** `packages/ui/src/components/settings/` [primitive] Cardi-style settings UI preloaded via `MASTER_DATA_ENTRIES` | Say: "render a settings tree form", "fetch setting catalog in UI" | Use: `<SettingTreeView resourceModel="Project" ... />` | Reach: `import { SettingTreeView, SettingField } from '@template/ui/components/settings'`

### Class `project-integrations`
- **ProjectIntegration / ProjectIntegrationResource / projectIntegrationOwner** `apps/api/src/hooks/projectIntegrationOwner/hook.ts` [primitive] Same-tenant project-to-integration links with upsert-revive semantics and per-link settings | Say: "link an integration to a project", "enforce same-tenant project integration" | Use: `POST /api/v1/project/:id/projectIntegrations` | Reach: `apps/api/src/modules/projectIntegration/`
- **ProjectIntegrationsSection / ProjectsPage / ProjectDetailPage / projectContextQueries** `packages/ui/src/components/projects/ProjectIntegrationsSection.tsx` [primitive] 3-scope project & link UI with expandable per-link `<SettingTreeView>` and `renderProjectIntegrationResources` slot | Say: "project integrations UI" | Use: `<ProjectIntegrationsSection project={project} />` | Reach: `packages/ui/src/components/projects/ProjectIntegrationsSection.tsx`

## 4. The specifics, in full

# Settings & Attribute Model Capability

Template provides a reusable, Narrow Layer 1 (values-table) **Attribute** model capability (`packages/db/src/lib/attributes/`) modeled directly on the encrypted-fields capability (`packages/db/src/lib/encryption/`), with `Setting` (`packages/db/prisma/schema/setting.prisma`) as its first registered model.

---

## Attribute Model Capability (`packages/db/src/lib/attributes/`)

Every Prisma model registered in `ATTRIBUTE_MODELS` (`packages/db/src/lib/attributes/registry.ts`) carries the uniform 5-column typed value contract:

- `valueBoolean Boolean?`
- `valueText String?`
- `valueNumber Float?`
- `valueDate DateTime?`
- `valueJson Json?` (with `@@index([valueJson], type: Gin)` for `multiSelect` `array_contains` queries)

No `valueType` discriminator column is required on the row: the type, options and conditions live in the definition layer above (the setting trees for `Setting`, or a future DB definition table via `locatorField`). Both `locatorField` and `valueTypeField` are optional on `AttributeModelConfig` so `Setting` (`locatorField: 'key'`) and future custom attribute value tables share the exact same capability.

- **Model registry (`packages/db/src/lib/attributes/registry.ts`)**: `ATTRIBUTE_MODELS` declares each model's optional `locatorField`, `valueTypeField`, `resourceModelField`, `disabledField`, and definition lookups: `resolveDefinition(locator)` (what a locator means, for reading and encoding) and optional `fetchDefinitionForRow(row)` (the definition the row's own resource holds, for the write check). Exposes `isAttributeModel()`, `attributeModelConfig()`, and `attributeFieldsByModel()` (mirroring `encryptedFieldsByModel()`).
- **Shared resolver (`packages/db/src/lib/attributes/resolveAttributeTarget.ts`)**: `resolveAttributeTarget()` is the single shared lookup used by both writers and query operators, resolving `{ config, definition, locatorFilter, valueType, column }` (supporting both code-defined registries and caller-supplied definitions).
- **Schema & index validator (`packages/db/src/lib/attributes/validation/`)**: atomic checks (`checkAttributeColumns`, `checkAttributeScalarIndexes`, `checkAttributeGinIndex`) composed into `attributeModelViolations()` and throwing `validateAttributeModels()`, verifying against `prismaMap` (`packages/db/src/generated/prismaMap.gen.ts`) and the Prisma schema (stripping comments) that every registered model has all 5 optional non-list typed columns with exact scalar types, leading scalar value indexes (`[column]` or `[locatorField, column]`), and a Postgres `GIN` index on `valueJson`.
- **Parsing (`packages/db/src/lib/attributes/parsing/`)**: `unpackAttributeValue(row, valueType?)`, `decodeStoredAttributeValue(model, row)`, and `decodeAttributeValue(model, row)` read the active typed value (falling back to `defaultValue` when disabled or unset).
- **Writing (`packages/db/src/lib/attributes/writing/`)**:
  - `packAttributeValue(valueType, value)`, `encodeAttributeColumns(model, locator, value)`, and `buildAttributeUpsertData(model, locator, value)` validate against `valueType` (`boolean`, `text`, `number`, `date`, `json`, `multiSelect`), optional `options` and optional json-rules `conditions`, deduplicate & canonically sort `string[]` for `multiSelect` (while leaving plain `json` arrays untouched), populate the matching typed column, and clear sibling columns to `null` (`Prisma.DbNull` for `valueJson`; `Prisma.JsonNull` is rejected).
  - `validateAttributeWrite(model, row)` throws `AttributeValidationError` on invalid writes (mapped to HTTP 422 in `errorHandlerMiddleware`).
- **Typed Prisma operators (`packages/db/src/lib/attributes/operators/`)**: atomic operator modules (`whereEquals.ts`, `whereIn.ts`, `whereRange.ts`, `whereMultiSelect.ts`, `orderBy.ts`) reusing `resolveAttributeTarget()` + `parseAttributeValue()`:
  - `attributeWhereEquals(model, locator, value)` (canonical sorted set equality on `multiSelect`)
  - `attributeWhereIn(model, locator, values)`
  - `attributeWhereRange(model, locator, range)` (`gt`, `gte`, `lt`, `lte` for `number` and `date`)
  - `attributeWhereMultiSelectContains`, `attributeWhereMultiSelectContainsAll`, `attributeWhereMultiSelectContainsAny` (`valueJson: { array_contains: ... }`, utilizing Postgres `GIN`)
  - `attributeOrderBy(model, locator, direction)` (scalar `valueType`s: `boolean`, `text`, `number`, `date`)
- **Write-time invariant hook (`packages/db/src/lib/attributes/hook.ts`)**: `registerAttributeValidationHook()` uses shared `applyWriteDataOverPreviousRow` (`packages/db/src/utils/applyWriteDataOverPreviousRow.ts`) and generic `isTombstoneOnlyUpdate` (`packages/db/src/utils/isTombstoneOnlyUpdate.ts`, covering soft-deletes and revives `{ deletedAt: null }`) to refuse a locator the row's resource doesn't hold (`fetchDefinitionForRow`), enforce `validateAttributeWrite()`, canonicalize `multiSelect` arrays (including scoped `updateManyAndReturn`), and normalize `date` values on `create`, `createManyAndReturn`, `update`, `updateManyAndReturn`, and `upsert`. Each model's `locatorField` is refused on update via `ImmutableFieldsOverrides` (`apps/api/src/hooks/immutableFields/registry.ts`).
- **Browser-safe shared protocol (`packages/shared/src/attributes/`)**: split into atomic `typing/` (`ATTRIBUTE_VALUE_TYPES`, `ATTRIBUTE_FIELD_KIND_BY_VALUE_TYPE`, `AttributeFieldDefinition` with optional `options` and `conditions`, `AttributeValidationError`), `parsing/` (`parseAttributeValue`, `parseAttributeDate`, `deduplicateMultiSelect`, `isStringArray`, `attributeColumnForValueType`, `decodeAttributeColumnValue`, `populatedAttributeColumns`), and `writing/` (`encodeAttributeValue`, `validateAttributeValue`, `validateAttributeTypedColumns`) with zero Prisma dependencies.

---

## `Setting` & `ProjectIntegration` Primitives

- **Dual polymorphism on `resourceModel` (`packages/db/prisma/schema/setting.prisma`)**: Attaches to all 8 resource models — `User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`, `Project`, `Integration`, and `ProjectIntegration` — via `SettingResourceModel`, non-nullable `resourceId`, and typed FKs, registered in `PolymorphismRegistry` (`packages/db/src/registries/falsePolymorphism.ts`) and `ParentEdgeRegistry` (`packages/db/src/registries/parentEdges.ts`).
- **`ProjectIntegration` (`packages/db/prisma/schema/projectIntegration.prisma`)**: Links a `Project` to an `Integration` within the same tenant boundary (enforced by `projectIntegrationOwner` in `apps/api/src/hooks/projectIntegrationOwner/hook.ts` and tombstoned on cross-org space transfer in `apps/api/src/modules/inquiry/services/transferSpace/index.ts`). Registered in `ParentEdgeRegistry` (`ProjectIntegration → Project`), `AUDIT_ENABLED_MODELS`, and `db:ProjectIntegration` ReBAC (`create` requires `project:manage` + `integration:operate`; `delete` allows `project:manage` OR `integration:manage`). Linking is an upsert on a plain `(projectId, integrationId)` unique: linking twice returns the link, and linking a removed one revives it with what was deleted with it.
- **Partial unique indexes**: One active row per `(resource, key)` (`WHERE "resourceModel" = '...' AND "deletedAt" IS NULL`), isolating every arm and freeing keys immediately on soft-delete.
- **Definitions** are the setting trees below.

---

## Setting trees: how settings are defined and namespaced

Decided with Aron 2026-11-25 (R-2026-11-25-04), template #338.

### What it is for

A setting is a value a resource holds: a user's timezone, a Chorus integration's L1 box limits. This layer says which settings exist on which resource, under what key, with what values allowed, and who may read and change them. It does not cascade: a reader that wants "the link's value, else the integration's, else the default" builds that itself. Rules across settings (min ≤ max) belong to the feature that owns them.

### The shape

`SETTING_TREES` (`packages/shared/src/settings/trees.ts`) holds one tree per resource model. Every key in a tree is one of three shapes:

| Key | Example | Is |
|---|---|---|
| `__name` | `__read`, `__manage`, `__label` | metadata of that branch or leaf |
| `field:value` | `provider:chorus` | a kind branch: applies only when the resource's `field` is `value`; adds nothing to the key |
| anything else | `general`, `l1`, `boxesMax` | a branch, or a leaf when it has `valueType` |

A leaf is `valueType` (`boolean`, `text`, `number`, `date`, `multiSelect`; no `json` settings), `defaultValue`, `label`, `description`, and optionally `options` (`{ value, label }[]`) and `conditions` (a json-rules condition on `{ value }`). A value must be of its type, AND one of `options` when there are options, AND pass `conditions` when there are conditions (`validateAttributeValue`, the same function on server and client). Trees are plain data: `/setting/info` serves them as written.

```ts
Project: {
  __read: 'read',
  __manage: 'manage',
  general: { __label: 'General', defaultTimezone },  // a plain const, reused across trees
},
ProjectIntegration: {
  __read: 'read',
  __manage: 'manage',
  'provider:chorus': {
    chorus: {
      l1: { boxesMax: { valueType: 'number', defaultValue: 1, label: 'Maximum boxes', description: '…',
        conditions: { field: 'value', operator: Operator.lessThanEquals, value: 20, error: 'At most 20' } } },
      enabled: { valueType: 'boolean', defaultValue: true, label: 'Enabled', description: '…', __manage: 'operate' },
    },
  },
},
```

### The rules

- **A key is the leaf's full path** from the top of the tree (`general.defaultTimezone`, `chorus.l1.boxesMax`), skipping `__` and `field:value` keys. It is stored as is in `Setting.key`.
- **`settingAt(tree, key, kinds)`** reads the path down to the leaf, then walks back up: the nearest `__read` / `__manage` wins (`read ??= node.__read`). Every root sets both, so every leaf has both. A kind branch's own `__read` / `__manage` count only for the settings declared under it, never for a plain branch of the same name it merges into.
- **`settingsIn(tree, kinds, path?)`** lists every setting a resource holds, in declaration order, or only those at or under `path`. `'every'` as kinds includes every kind branch: what a tree can ever hold.
- **`settingChildrenFor(branch, kinds)`** is the one place kinds are handled: a branch's own children plus those of its matching kind branches, branches of one name merged at every depth.
- **Kinds of an integration or link** are `settingResourceKindsOf(resourceModel, provider)` (`{}` for every other model): its `provider` column. A family's shared settings don't nest in the Integration tree: they belong to the family's own record and tree (FEAT-034). The server reads kinds with `fetchSettingResourceKinds`.
- **Order is declaration order.** JavaScript keeps string keys in insertion order through JSON; integer-like names are refused.
- **One meaning per key:** wherever a key is placed it has the same type, options, conditions and default; permissions may differ by model, but not across one model's kinds.
- **Shared pieces are plain consts** placed with spread or by reference.
- **Typed keys:** `SettingKeyOf<'Project'>` is the union of a model's keys, derived from its tree.

### Where it is used

- **Write check, once, in the attributes layer:** `ATTRIBUTE_MODELS.setting.fetchDefinitionForRow` (`fetchSettingDefinitionForRow`) reads the row's resource kinds and asks `settingAt`; nothing there refuses the write (`AttributeValidationError`, 422), otherwise the value is checked against it. Every writer meets it. A revive (`{ deletedAt: null }` only) skips it; a revived row whose key a tree has since dropped stays out of sight, since readers list only what the tree holds.
- **`db:setting`** (`settingResourcePermissionFromTrees`): per key, per model holding it, the leaf's `manage` (and `read`, or `manage`) on `resource<Model>`. A batch `PATCH` key the tree doesn't hold has no rule; the service answers that denial with 422 after asking `fetchSettingDefinitionForRow`, and 403 otherwise.
- **Reads:** the list route returns the stored settings the caller can read, limited to `settingsIn` for the resource's kinds (`?path=` narrows to a branch through `settingsIn`). The frontend decides what it can manage from each leaf's `manage`.
- **UI:** `assembleResourceSettings` joins `settingsIn` with the rows; `SettingTreeView` renders the tree with `settingChildrenFor` (labelled branches as headings, leaves as `SettingField`s), optionally one branch with `path`. `SettingField` offers `options` as a select or pills and shows a failing condition's message.

### Known holes

- No `json` settings: conditions can check fields of an object but not forbid other keys.
- A `date` value is any date the type parse reads; there is no stricter date format.

---

## API Surface (Parent-Scoped Raw `GET`, Atomic Batch `PATCH`, Single `DELETE`)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/setting/info` | Public master-data discovery: `types.trees`, one setting tree per resource model, as written (`settingInfoRoute`). |
| `GET` | `/api/v1/{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id\|project/:id\|integration/:id\|projectIntegration/:id}/settings` | Returns **raw `Setting[]`** (`SettingScalarSchema`) for the parent resource, gated by `validatePermission('read')` on the parent, backed by Redis `fetchThroughCache` on `cacheKey('setting', { resourceModel, resourceId })` (automatically invalidated by `cacheKeysByModel.Setting`), and limited to what the resource's tree holds for its kinds, and filtered in memory per key via `readResourceSettings()` (`db:Setting:read`). Filterable by `path` (a key-path prefix) and `key`. |
| `PATCH` | `/api/v1/{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id\|project/:id\|integration/:id\|projectIntegration/:id}/settings` | Atomic batch upsert (`Array<{ key, value, disabled? }>`) via `upsertResourceSettings()`: rejects empty arrays and duplicate keys (422), authorizes all keys upfront (`db:Setting:manage`, 403; a key the resource's tree doesn't hold is 422), sorts keys lexicographically, locks via `db.findForUpdate(..., { upserting: true })` inside `db.txn`, and returns **raw `Setting[]`**. |
| `GET` | `/api/v1/setting/{id}` | Read a single raw stored setting row (`settingReadRoute`, `validatePermission('read')`). |
| `DELETE` | `/api/v1/setting/{id}` | Soft-delete a stored setting row to reset it to its default (`settingDeleteRoute`, `validatePermission('manage')`). |
| `GET` | `/api/admin/setting` | Superadmin paginated listing of all stored setting rows (`adminSettingReadManyRoute`). |
| `GET` / `POST` | `/api/v1/project/{id}/projectIntegrations` | List or link an Integration to a Project (`projectReadManyProjectIntegrations`, `projectCreateProjectIntegration`). |
| `GET` / `DELETE` | `/api/v1/projectIntegration/{id}` | Read or soft-delete a `ProjectIntegration` link (`projectIntegrationRead`, `projectIntegrationDelete`). |

---

## Frontend Cardi-Style Master Data & Settings UX (`packages/ui/`)

- **Client-side assembly (`packages/shared/src/settings/assemble.ts`)**: `assembleResourceSettings(catalog, rawRows, resourceModel, { kinds?, path?, keys? })` lists the resource tree's settings in declaration order with raw `Setting[]` values and defaults; `diffSettingDrafts(assembled, drafts)` computes the minimal dirty batch `PATCH` payload.
- **Master-data preload & hook (`packages/ui/src/lib/masterData/`)**: `setting` (`/api/v1/setting/info`) is registered in `MASTER_DATA_ENTRIES` so it preloads in the authenticated startup batch alongside other `/info` catalogs (`POST /api/v1/batch/execute`), consumed via `useSettingInfo()` / `useSettingCatalog()` with infinite `staleTime`/`gcTime` and individual fallback fetch.
- **Context & target queries (`packages/ui/src/lib/settingContextQueries.ts`)**: `settingContextQueries` (for `User`, `Organization`, `OrganizationUser`, `Space`, `SpaceUser`) + `settingQueriesForTarget()` (for `Project`, `Integration`, `ProjectIntegration`) + single-row `settingDelete`.
- **Reusable components (`packages/ui/src/components/settings/`)**: `<SettingField>` renders all 6 `AttributeValueType`s (`SearchableSelect` when enum options `> 12`, `Select` when `<= 12`, `Input`, checkbox, `datetime-local`, checkbox pills, validated JSON textarea) with read-only `disabledText` and single-row Reset (`DELETE`); `<SettingTreeView>` renders a resource's tree (or one branch with `path`) with raw rows, dirty-diff batch Save and each leaf's `manage` checked on the hydrated resource (`packages/ui/src/lib/hydrateRecordForPermissions.ts`). `SettingsPage` (Settings → Settings, `/settings/settings` in `web`, `admin` and `superadmin`) renders the tree of wherever you are, plus your membership's in an organization or space; Profile keeps name, password and two-factor. It is also mounted in `IntegrationsPage`, `ProjectDetailPage` and `ProjectIntegrationsSection`.
- **Projects & ProjectIntegrations UI (`packages/ui/src/pages/ProjectsPage.tsx`, `ProjectDetailPage.tsx`, `packages/ui/src/components/projects/ProjectIntegrationsSection.tsx`, `packages/ui/src/lib/projectContextQueries.ts`)**: 3-scope project listing/creation, nested routes (`/projects`, `/projects/$id/settings`, `/projects/$id/integrations`) across `web`, `admin`, and `superadmin`, containment-grouped connectable integrations, expandable per-link `<SettingTreeView>` + `renderProjectIntegrationResources` extension slot.

### 4b. Code entries

- **settingAt** `packages/shared/src/settings/settingAt.ts#settingAt` export const settingAt = (
- **settingResourcePermission** `packages/permissions/src/rebac/settingResourcePermission.ts#settingResourcePermission` export const settingResourcePermission = settingResourcePermissionFromTrees(SETTING_TREES);
- **settingInfoController** `apps/api/src/modules/setting/controllers/settingInfo.ts#settingInfoController` export const settingInfoController = makeController(settingInfoRoute, async (_c, respond) =>

### 4b. Code entries

- **registerAttributeValidationHook** `packages/db/src/lib/attributes/hook.ts#registerAttributeValidationHook` Registers write-time invariant hooks across every model declared in `ATTRIBUTE_MODELS`: - Enforces at most one populated typed value column (and exact schema match when code-defined) - Deduplicates & canonically sorts lists in `valueJsonArray` and normalizes `date` values - Skips re-validation on tombstone-only (`{ deletedAt }`) updates so soft-delete cascades & revives never fail
- **registerProjectIntegrationOwnerHook** `apps/api/src/hooks/projectIntegrationOwner/hook.ts#registerProjectIntegrationOwnerHook` export const registerProjectIntegrationOwnerHook = () => {
- **registerProjectIntegrationResourceHook** `apps/api/src/hooks/projectIntegrationResource/hook.ts#registerProjectIntegrationResourceHook` export const registerProjectIntegrationResourceHook = () => {

### 4b. Code entries

- **ATTRIBUTE_MODELS** `packages/db/src/lib/attributes/registry.ts#ATTRIBUTE_MODELS` Registry of Prisma models opting into the 6-column Attribute capability (`valueBoolean`, `valueText`, `valueNumber`, `valueDate`, `valueJson`, `valueJsonArray`), mirroring `ENCRYPTED_MODELS` in `packages/db/src/lib/encryption/registry.ts`.
- **AttributeModelName** `packages/db/src/lib/attributes/registry.ts#AttributeModelName` export type AttributeModelName = keyof typeof ATTRIBUTE_MODELS;
- **isAttributeModel** `packages/db/src/lib/attributes/registry.ts#isAttributeModel` Returns true if `model` (accessor or PascalCase model name) is registered in ATTRIBUTE_MODELS.
- **attributeModelConfig** `packages/db/src/lib/attributes/registry.ts#attributeModelConfig` Returns the AttributeModelConfig for a registered accessor or PascalCase model name.
- **attributeFieldsByModel** `packages/db/src/lib/attributes/registry.ts#attributeFieldsByModel` Derives `{ ModelName: [locatorField?, ...ATTRIBUTE_COLUMN_NAMES] }` from `ATTRIBUTE_MODELS` (mirroring `encryptedFieldsByModel()`). Keys are PascalCase Prisma model names.
- **ValidateAttributeModelsOptions** `packages/db/src/lib/attributes/validation/validateAttributeModels.ts#ValidateAttributeModelsOptions` export type ValidateAttributeModelsOptions = {
- **validateAttributeModels** `packages/db/src/lib/attributes/validation/validateAttributeModels.ts#validateAttributeModels` export const validateAttributeModels = ({

### 4a. Doc sections

- `docs/claude/SETTINGS.md`: Attribute Model Capability (packages/db/src/lib/attributes/); Setting & ProjectIntegration Primitives; Setting trees: how settings are defined and namespaced; API Surface (Parent-Scoped Raw GET, Atomic Batch PATCH, Single DELETE); Frontend Cardi-Style Master Data & Settings UX (packages/ui/)

<!-- unit doc:docs/claude/SETTINGS.md -->
**Source:** `docs/claude/SETTINGS.md` § Attribute Model Capability (packages/db/src/lib/attributes/)

#### Attribute Model Capability (`packages/db/src/lib/attributes/`)

Every Prisma model registered in `ATTRIBUTE_MODELS` (`packages/db/src/lib/attributes/registry.ts`) carries the uniform 6-column typed value contract:

- `valueBoolean Boolean?`
- `valueText String?`
- `valueNumber Float?`
- `valueDate DateTime?`
- `valueJson Json?` (raw JSON; only compared whole, which a GIN index doesn't serve, so it needs none)
- `valueJsonArray Json?` (`text[]`, `number[]` and `boolean[]`, tagged `/// @jsonArray(typeBy: key)`, with `@@index([valueJsonArray], type: Gin)`)

Lists have their own column so that everything in it is a list. A search on a column that may hold lists or text has to check for both, and that check can't use the GIN index. What a list holds differs by row: the definition its `key` names says so, and a list never mixes types. The one GIN index finds an item of any of the three types (`10` is not `'10'`). It doesn't serve a comparison inside a list, such as an item over 5; that reads every list its key has. A rule that names the `key` and an item uses the index too, since the column is tagged `@jsonArray`. `lensFor` tells json-rules what each list setting holds (`settingListItemTypes`), so a rule that looks for an item of another type is refused. There is no `date[]`: JSON keeps a date as text, which Postgres can't compare as a date.

No `valueType` discriminator column is required on the row: the type, options and conditions live in the definition layer above (the setting trees for `Setting`, or a future DB definition table via `locatorField`). Both `locatorField` and `valueTypeField` are optional on `AttributeModelConfig` so `Setting` (`locatorField: 'key'`) and future custom attribute value tables share the exact same capability.

- **Model registry (`packages/db/src/lib/attributes/registry.ts`)**: `ATTRIBUTE_MODELS` declares each model's optional `locatorField`, `valueTypeField`, `resourceModelField`, `disabledField`, and definition lookups: `resolveDefinition(locator)` (what a locator means, for reading and encoding) and optional `fetchDefinitionForRow(row)` (the definition the row's own resource holds, for the write check). Exposes `isAttributeModel()`, `attributeModelConfig()`, and `attributeFieldsByModel()` (mirroring `encryptedFieldsByModel()`).
- **Shared resolver (`packages/db/src/lib/attributes/resolveAttributeTarget.ts`)**: `resolveAttributeTarget()` is the single shared lookup used by both writers and query operators, resolving `{ config, definition, locatorFilter, valueType, column }` (supporting both code-defined registries and caller-supplied definitions).
- **Column and index check (`packages/db/src/lib/attributes/validation/`)**: `checkAttributeColumns` and `checkAttributeIndexes`, run on every registered model by `validateAttributeModels()`, which throws one error listing everything missing. It reads `prismaMap` (`packages/db/src/generated/prismaMap.gen.ts`) and goes column by column: all 6 are optional, non-list and of the exact type; `valueBoolean`, `valueText`, `valueNumber` and `valueDate` each lead a BTree index (`[column]` or `[locatorField, column]`), and `valueJsonArray` has a `GIN` index. `valueJson` needs none. A model missing one fails `packages/db/src/lib/attributes/validation.test.ts` with the `@@index` line to add. A trigram index on `valueText` serves `fuzzy` and does not count as its BTree.
- **Parsing (`packages/db/src/lib/attributes/parsing/`)**: `unpackAttributeValue(row, valueType?)`, `decodeStoredAttributeValue(model, row)`, and `decodeAttributeValue(model, row)` read the active typed value (falling back to `defaultValue` when disabled or unset).
- **Writing (`packages/db/src/lib/attributes/writing/`)**:
  - `packAttributeValue(valueType, value)`, `encodeAttributeColumns(model, locator, value)`, and `buildAttributeUpsertData(model, locator, value)` validate against `valueType` (`boolean`, `text`, `number`, `date`, `json`, `text[]`, `number[]`, `boolean[]`), optional `options` and optional json-rules `conditions`, deduplicate & canonically sort a list (while leaving plain `json` arrays untouched), populate the matching typed column, and clear sibling columns to `null` (`Prisma.DbNull` for `valueJson` and `valueJsonArray`; `Prisma.JsonNull` is rejected).
  - `validateAttributeWrite(model, row)` throws `AttributeValidationError` on invalid writes (mapped to HTTP 422 in `errorHandlerMiddleware`).
- **Typed Prisma operators (`packages/db/src/lib/attributes/operators/`)**: atomic operator modules (`whereEquals.ts`, `whereIn.ts`, `whereRange.ts`, `whereList.ts`, `orderBy.ts`) reusing `resolveAttributeTarget()` + `parseAttributeValue()`:
  - `attributeWhereEquals(model, locator, value)` (canonical sorted set equality on a list)
  - `attributeWhereIn(model, locator, values)`
  - `attributeWhereRange(model, locator, range)` (`gt`, `gte`, `lt`, `lte` for `number` and `date`)
  - `attributeWhereListContains`, `attributeWhereListContainsAll`, `attributeWhereListContainsAny` (`valueJsonArray: { array_contains: ... }`, utilizing Postgres `GIN`; an item of another type than the list's is refused)
  - `attributeOrderBy(model, locator, direction)` (scalar `valueType`s: `boolean`, `text`, `number`, `date`)
- **Write-time invariant hook (`packages/db/src/lib/attributes/hook.ts`)**: `registerAttributeValidationHook()` uses shared `applyWriteDataOverPreviousRow` (`packages/db/src/utils/applyWriteDataOverPreviousRow.ts`) and generic `isTombstoneOnlyUpdate` (`packages/db/src/utils/isTombstoneOnlyUpdate.ts`, covering soft-deletes and revives `{ deletedAt: null }`) to refuse a locator the row's resource doesn't hold (`fetchDefinitionForRow`), enforce `validateAttributeWrite()`, canonicalize lists (including in `updateManyAndReturn`), and normalize `date` values on `create`, `createManyAndReturn`, `update`, `updateManyAndReturn`, and `upsert`. Each model's `locatorField` is refused on update via `ImmutableFieldsOverrides` (`apps/api/src/hooks/immutableFields/registry.ts`).
- **Browser-safe shared protocol (`packages/shared/src/attributes/`)**: split into atomic `typing/` (`ATTRIBUTE_VALUE_TYPES`, `ATTRIBUTE_FIELD_KIND_BY_VALUE_TYPE`, `AttributeFieldDefinition` with optional `options` and `conditions`, `AttributeValidationError`), `parsing/` (`parseAttributeValue`, `parseAttributeDate`, `canonicalList`, `isAttributeList`, `attributeColumnForValueType`, `attributeValueTypeForColumn`, `decodeAttributeColumnValue`, `populatedAttributeColumns`), and `writing/` (`encodeAttributeValue`, `validateAttributeValue`, `validateAttributeTypedColumns`) with zero Prisma dependencies.

---

<!-- unit doc:docs/claude/SETTINGS.md -->
**Source:** `docs/claude/SETTINGS.md` § Setting & ProjectIntegration Primitives

#### `Setting` & `ProjectIntegration` Primitives

- **Dual polymorphism on `resourceModel` (`packages/db/prisma/schema/setting.prisma`)**: Attaches to all 9 resource models — `User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`, `Project`, `Integration`, `ProjectIntegration`, and `IntegrationFamily` — via `SettingResourceModel`, non-nullable `resourceId`, and typed FKs, registered in `PolymorphismRegistry` (`packages/db/src/registries/falsePolymorphism.ts`) and `ParentEdgeRegistry` (`packages/db/src/registries/parentEdges.ts`).
- **`ProjectIntegration` (`packages/db/prisma/schema/projectIntegration.prisma`)**: Links a `Project` to an `Integration` within the same tenant boundary (enforced by `projectIntegrationOwner` in `apps/api/src/hooks/projectIntegrationOwner/hook.ts` and tombstoned on cross-org space transfer in `apps/api/src/modules/inquiry/services/transferSpace/index.ts`). Registered in `ParentEdgeRegistry` (`ProjectIntegration → Project`), `AUDIT_ENABLED_MODELS`, and `db:ProjectIntegration` ReBAC (`create` requires `project:manage` + `integration:operate`; `delete` allows `project:manage` OR `integration:manage`). Linking is an upsert on a plain `(projectId, integrationId)` unique: linking twice returns the link, and linking a removed one revives it with what was deleted with it.
- **Partial unique indexes**: One active row per `(resource, key)` (`WHERE "resourceModel" = '...' AND "deletedAt" IS NULL`), isolating every arm and freeing keys immediately on soft-delete.
- **Definitions** are the setting trees below.

---

<!-- unit doc:docs/claude/SETTINGS.md -->
**Source:** `docs/claude/SETTINGS.md` § Setting trees: how settings are defined and namespaced

#### Setting trees: how settings are defined and namespaced

Decided with Aron 2026-11-25 (R-2026-11-25-04), template #338.

##### What it is for

A setting is a value a resource holds: a user's timezone, a Chorus integration's L1 box limits. This layer says which settings exist on which resource, under what key, with what values allowed, and who may read and change them. It does not cascade: a reader that wants "the link's value, else the integration's, else the default" builds that itself. Rules across settings (min ≤ max) belong to the feature that owns them.

##### The shape

`SETTING_TREES` (`packages/shared/src/settings/trees.ts`) holds one tree per resource model. Every key in a tree is one of three shapes:

| Key | Example | Is |
|---|---|---|
| `__name` | `__read`, `__manage`, `__label` | metadata of that branch or leaf |
| `field:value` | `provider:chorus` | a kind branch: applies only when the resource's `field` is `value`; adds nothing to the key |
| anything else | `general`, `l1`, `boxesMax` | a branch, or a leaf when it has `valueType` |

A leaf is `valueType` (`boolean`, `text`, `number`, `date`, `text[]`, `number[]`, `boolean[]`; no `json` settings), `defaultValue`, `label`, `description`, and optionally `options` (`{ value, label }[]`) and `conditions` (a json-rules condition on `{ value }`). A value must be of its type, AND one of `options` when there are options, AND pass `conditions` when there are conditions (`validateAttributeValue`, the same function on server and client). Trees are plain data: `/setting/info` serves them as written.

```ts
Project: {
  __read: 'read',
  __manage: 'manage',
  general: { __label: 'General', defaultTimezone },  // a plain const, reused across trees
},
ProjectIntegration: {
  __read: 'read',
  __manage: 'manage',
  'provider:chorus': {
    chorus: {
      l1: { boxesMax: { valueType: 'number', defaultValue: 1, label: 'Maximum boxes', description: '…',
        conditions: { field: 'value', operator: Operator.lessThanEquals, value: 20, error: 'At most 20' } } },
      enabled: { valueType: 'boolean', defaultValue: true, label: 'Enabled', description: '…', __manage: 'operate' },
    },
  },
},
```

##### The rules

- **A key is the leaf's full path** from the top of the tree (`general.defaultTimezone`, `chorus.l1.boxesMax`), skipping `__` and `field:value` keys. It is stored as is in `Setting.key`.
- **`settingAt(tree, key, kinds)`** reads the path down to the leaf, then walks back up: the nearest `__read` / `__manage` wins (`read ??= node.__read`). Every root sets both, so every leaf has both. A kind branch's own `__read` / `__manage` count only for the settings declared under it, never for a plain branch of the same name it merges into.
- **`settingsIn(tree, kinds, path?)`** lists every setting a resource holds, in declaration order, or only those at or under `path`. `'every'` as kinds includes every kind branch: what a tree can ever hold.
- **`settingChildrenFor(branch, kinds)`** is the one place kinds are handled: a branch's own children plus those of its matching kind branches, branches of one name merged at every depth.
- **Kinds** are `settingResourceKindsOf(resourceModel, { provider, key })` (`{}` for every other model): an integration's or link's `provider` column (`provider:chorus`), a family's `key` column (`key:atlassian`). A family's shared settings don't nest in the Integration tree: they belong to the `IntegrationFamily` record and its own tree (FEAT-034), and its page renders that tree alone. The server reads kinds with `fetchSettingResourceKinds`.
- **Order is declaration order.** JavaScript keeps string keys in insertion order through JSON; integer-like names are refused.
- **One meaning per key:** wherever a key is placed it has the same type, options, conditions and default; permissions may differ by model, but not across one model's kinds.
- **Shared pieces are plain consts** placed with spread or by reference.
- **Typed keys:** `SettingKeyOf<'Project'>` is the union of a model's keys, derived from its tree.

##### Where it is used

- **Write check, once, in the attributes layer:** `ATTRIBUTE_MODELS.setting.fetchDefinitionForRow` (`fetchSettingDefinitionForRow`) reads the row's resource kinds and asks `settingAt`; nothing there refuses the write (`AttributeValidationError`, 422), otherwise the value is checked against it. Every writer meets it. A revive (`{ deletedAt: null }` only) skips it; a revived row whose key a tree has since dropped stays out of sight, since readers list only what the tree holds.
- **`db:setting`** (`settingResourcePermissionFromTrees`): per key, per model holding it, the leaf's `manage` (and `read`, or `manage`) on `resource<Model>`. A batch `PATCH` key the tree doesn't hold has no rule; the service answers that denial with 422 after asking `fetchSettingDefinitionForRow`, and 403 otherwise.
- **Reads:** the list route returns the stored settings the caller can read, limited to `settingsIn` for the resource's kinds (`?path=` narrows to a branch through `settingsIn`). The frontend decides what it can manage from each leaf's `manage`.
- **UI:** `assembleResourceSettings` joins `settingsIn` with the rows; `SettingTreeView` renders the tree with `settingChildrenFor` (labelled branches as headings, leaves as `SettingField`s), optionally one branch with `path`. `SettingField` offers `options` as a select or pills and shows a failing condition's message.

##### Known holes

- No `json` settings: conditions can check fields of an object but not forbid other keys.
- A `date` value is any date the type parse reads; there is no stricter date format.

---

<!-- unit doc:docs/claude/SETTINGS.md -->
**Source:** `docs/claude/SETTINGS.md` § API Surface (Parent-Scoped Raw GET, Atomic Batch PATCH, Single DELETE)

#### API Surface (Parent-Scoped Raw `GET`, Atomic Batch `PATCH`, Single `DELETE`)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/setting/info` | Public master-data discovery: `types.trees`, one setting tree per resource model, as written (`settingInfoRoute`). |
| `GET` | `/api/v1/{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id\|project/:id\|integration/:id\|projectIntegration/:id\|integrationFamily/:id}/settings` | Returns **raw `Setting[]`** (`SettingScalarSchema`) for the parent resource, gated by the route's declared `permission: 'read'` on the parent, backed by Redis `fetchThroughCache` on `cacheKey('setting', { resourceModel, resourceId })` (automatically invalidated by `cacheKeysByModel.Setting`), and limited to what the resource's tree holds for its kinds, and filtered in memory per key via `readResourceSettings()` (`db:Setting:read`). Filterable by `path` (a key-path prefix) and `key`. |
| `PATCH` | `/api/v1/{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id\|project/:id\|integration/:id\|projectIntegration/:id\|integrationFamily/:id}/settings` | Atomic batch upsert (`Array<{ key, value, disabled? }>`) via `upsertResourceSettings()`: the route refuses an empty array and the writer duplicate keys (422), authorizes all keys upfront (`db:Setting:manage`, 403; a key the resource's tree doesn't hold is 422), sorts keys lexicographically, locks via `db.findForUpdate(..., { upserting: true })` inside `db.txn`, and returns **raw `Setting[]`**. |
| `GET` | `/api/v1/setting/{id}` | Read a single raw stored setting row (`settingReadRoute`, `permission: 'read'`). |
| `DELETE` | `/api/v1/setting/{id}` | Soft-delete a stored setting row to reset it to its default (`settingDeleteRoute`, `permission: 'manage'`). |
| `GET` | `/api/admin/setting` | Superadmin paginated listing of all stored setting rows (`adminSettingReadManyRoute`). |
| `GET` / `POST` | `/api/v1/project/{id}/projectIntegrations` | List or link an Integration to a Project (`projectReadManyProjectIntegrations`, `projectCreateProjectIntegration`). |
| `GET` / `POST` | `/api/v1/integration/{id}/projectIntegrations` | List readable `ProjectIntegration` records (with `project` and not-deleted, tracked/missing `projectIntegrationResources`) or create/link many `ProjectIntegration` records (existing `projectId` or inline `project` create + optional `resources` with `isIdentity`) in one transaction (`integrationReadManyProjectIntegrations`, `integrationCreateManyProjectIntegrations`). |
| `GET` / `DELETE` | `/api/v1/projectIntegration/{id}` | Read or soft-delete a `ProjectIntegration` (`projectIntegrationRead`, `projectIntegrationDelete`; cascades to its `ProjectIntegrationResource` rows). |
| `DELETE` | `/api/v1/projectIntegrationResource/{id}` | Soft-delete a `ProjectIntegrationResource` (`projectIntegrationResourceDelete`). |

---

<!-- unit doc:docs/claude/SETTINGS.md -->
**Source:** `docs/claude/SETTINGS.md` § Frontend Cardi-Style Master Data & Settings UX (packages/ui/)

#### Frontend Cardi-Style Master Data & Settings UX (`packages/ui/`)

- **Client-side assembly (`packages/shared/src/settings/assemble.ts`)**: `assembleResourceSettings(tree, rawRows, { kinds?, path? })` lists the resource tree's settings in declaration order with raw `Setting[]` values and defaults; `diffSettingDrafts(assembled, drafts)` computes the minimal dirty batch `PATCH` payload.
- **Master-data prefetch & hook (`packages/ui/src/lib/masterData/`)**: `setting` (`/api/v1/setting/info`) is registered in `MASTER_DATA_QUERIES` so it is prefetched in the authenticated startup batch alongside other `/info` catalogs (`POST /api/v1/batch/execute`), consumed as the setting trees via `settingCatalogQueryOptions` in a `Skeleton`, or `useSettingCatalog()` where the page carries on without it, with infinite `staleTime`/`gcTime` and individual fallback fetch.
- **Context & target queries (`packages/ui/src/lib/settingContextQueries.ts`)**: `settingContextQueries` (for `User`, `Organization`, `OrganizationUser`, `Space`, `SpaceUser`) + `settingQueriesForTarget()` (for `Project`, `Integration`, `ProjectIntegration`, `IntegrationFamily`) + single-row `settingDelete`.
- **Reusable components (`packages/ui/src/components/settings/`)**: `<SettingField>` renders every setting `valueType` (`SearchableSelect` when enum options `> 12`, `Select` when `<= 12`, `Input`, checkbox, `datetime-local`, checkbox pills for a list, which needs `options` to be edited here) with read-only `disabledText` and single-row Reset (`DELETE`); `<SettingTreeView>` renders a resource's tree (or one branch with `path`) with raw rows, dirty-diff batch Save and each leaf's `manage` checked on the hydrated resource (`packages/ui/src/lib/hydrateRecordForPermissions.ts`). `SettingsPage` (Settings → Settings, `/settings/settings` in `web`, `admin` and `superadmin`) renders the tree of wherever you are, plus your membership's in an organization or space; Profile keeps name, password and two-factor. It is also mounted in `IntegrationsPage`, `ProjectDetailPage`, `ProjectIntegrationsSection` and `IntegrationFamilyPage` (`/settings/integrations/families/:id`, reached from Integrations → Families and from a member's "Family settings" button: the family's products from the catalog as icons, connected ones in colour with a count past one, each with "Add product", then the family's tree).
- **Projects & ProjectIntegrations UI (`packages/ui/src/pages/ProjectsPage.tsx`, `ProjectDetailPage.tsx`, `packages/ui/src/components/projects/ProjectIntegrationsSection.tsx`, `packages/ui/src/lib/projectContextQueries.ts`)**: 3-scope project listing/creation, nested routes (`/projects`, `/projects/$id/settings`, `/projects/$id/integrations`) across `web`, `admin`, and `superadmin`, containment-grouped connectable integrations, expandable per-link `<SettingTreeView>` + `renderProjectIntegrationResources` extension slot.

### 4b. Code entries

- **Setting** `packages/db/prisma/schema/setting.prisma#Setting` model Setting {
- **SettingResourceModel** `packages/db/prisma/schema/setting.prisma#SettingResourceModel` enum SettingResourceModel {
- **resolveAttributeTarget** `packages/db/src/lib/attributes/resolveAttributeTarget.ts#resolveAttributeTarget` Single shared resolver for attribute writing and query operators. Looks up `ATTRIBUTE_MODELS` config, resolves the definition (code registry or caller-supplied Layer 2 definition), and returns `{ config, definition, locatorFilter, valueType, column }`.
- **ProjectIntegration** `packages/db/prisma/schema/projectIntegration.prisma#ProjectIntegration` model ProjectIntegration {
- **SETTING_TREES** `packages/shared/src/settings/trees.ts#SETTING_TREES` export const SETTING_TREES = {
- **assembleResourceSettings** `packages/shared/src/settings/assemble.ts#assembleResourceSettings` export const assembleResourceSettings = (
- **diffSettingDrafts** `packages/shared/src/settings/assemble.ts#diffSettingDrafts` Computes the minimal batch `PATCH` payload containing ONLY settings whose draft value differs from the assembled effective value.
- **settingContextQueries** `packages/ui/src/lib/settingContextQueries.ts#settingContextQueries` Tenant-context setting queries for User (me), Organization, OrganizationUser, Space, and SpaceUser.
- **settingQueriesForTarget** `packages/ui/src/lib/settingContextQueries.ts#settingQueriesForTarget` Explicit-target setting queries for Project, Integration, ProjectIntegration, and IntegrationFamily.
- **ProjectsPage** `packages/ui/src/pages/ProjectsPage.tsx#ProjectsPage` export const ProjectsPage = ({ onOpenProject }: ProjectsPageProps = {}) => {
- **ProjectIntegrationsSection** `packages/ui/src/components/projects/ProjectIntegrationsSection.tsx#ProjectIntegrationsSection` export const ProjectIntegrationsSection = ({
- **projectContextQueries** `packages/ui/src/lib/projectContextQueries.ts#projectContextQueries` Tenant-context project queries for User (me), Organization, OrganizationUser, Space, and SpaceUser.
- **connectableIntegrationScopesForProject** `packages/ui/src/lib/projectContextQueries.ts#connectableIntegrationScopesForProject` Returns the ordered containment scopes whose Integrations are legally connectable to `project` (mirroring `projectIntegrationOwner` DB hook invariants): - User -> [Personal] (only when the acting user owns the personal project) - Organization -> [Organization] - Space -> [Space, Organization] - OrganizationUser -> [Your integrations in {org} (when self), Organization] - SpaceUser -> [Your integrations in {space} (when self), Space, Your integrations in {org} (when self), Organization]
