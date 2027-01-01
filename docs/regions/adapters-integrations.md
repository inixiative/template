<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Adapters and Integrations: Warden knowledge (template)

**Routing:** Is this about environment adapters, broadcast registries, or Integrations (models, catalog validation, configuration, one-per limits, and resources): resolveAdapterForEnvironmentOrThrow, makeBroadcastRegistry (@template/shared/adapter), Integration model (5 owner kinds, provider enum, configuration Json?), @inixiative/integrations (v0.2.1: findProvider, integrationConfigurationSchemas, resourceExternalIdSchema, resourceMetadataSchema), validateIntegrationConfiguration, validateIntegrationResource, INTEGRATION_ONE_PER / isIntegrationOnePer (packages/shared/src/integrations/integrationOnePer.ts), IntegrationResource (tracked | missing | untracked via integrationResourceTransitions), IntegrationRecord / poisonIntegrationRecord / isIntegrationRecordPoisoned, createIntegration, or IntegrationsPage? Jobs: adding a provider-backed adapter (storage, errorReporter), creating/configuring an Integration, validating Integration.configuration or IntegrationResource against @inixiative/integrations, enforcing one-per-owner/project integration limits, or poisoning a failing IntegrationRecord.

## Glossary

**resolveAdapterForEnvironmentOrThrow**
Environment-keyed adapter selector (`@template/shared/adapter`) choosing one provider implementation per `NODE_ENV` (used by `storage` and `errorReporter`).

**makeBroadcastRegistry**
Fan-out adapter registry (`@template/shared/adapter`) invoking all registered providers concurrently via `Promise.allSettled`.

**Integration**
Prisma model (`packages/db/prisma/schema/integration.prisma`) representing a configured connection to an external system (`provider`, `configuration Json?`, `role`, `full`) owned by any of the 5 owner kinds (`User`, `OrganizationUser`, `Organization`, `Space`, `SpaceUser`).

**@inixiative/integrations**
Installed provider catalog library (`^0.2.1` in `@template/shared` and `api`) supplying `findProvider`, `integrationConfigurationSchemas`, `resourceExternalIdSchema`, and `resourceMetadataSchema`.

**validateIntegrationConfiguration**
Validator (`apps/api/src/modules/integration/validations/validateIntegrationConfiguration.ts`) checking `Integration.configuration` against `integrationConfigurationSchemas[provider.key]` (422 on mismatch or provider-less integration).

**validateIntegrationResource**
Validator (`apps/api/src/modules/integration/validations/validateIntegrationResource.ts`) checking `IntegrationResource` `kind`, `externalId`, and `metadata` against the `@inixiative/integrations` catalog (422 on mismatch).

**INTEGRATION_ONE_PER / isIntegrationOnePer**
Registry (`packages/shared/src/integrations/integrationOnePer.ts`) declaring which `Provider`s allow at most one active integration per `'owner'` or `'project'` scope.

**IntegrationResource**
Tracked external resource on an `Integration` whose `status` (`tracked` | `missing` | `untracked`) transitions strictly via `integrationResourceTransitions`.

**IntegrationRecord / poisonIntegrationRecord / isIntegrationRecordPoisoned**
Per-record sync attribution (`IntegrationRecord`) with poison-pill tracking so repeatedly failing external records stop tripping the circuit for healthy records.

## 1. What this Warden covers

1) Template's adapter pattern (`resolveAdapterForEnvironmentOrThrow`, `makeBroadcastRegistry`, `storage`, `errorReporter`) and 2) the `Integration`, `IntegrationResource`, and `IntegrationRecord` domain: `@inixiative/integrations@0.2.1` catalog validation (`validateIntegrationConfiguration`, `validateIntegrationResource`), `INTEGRATION_ONE_PER`, `createIntegration`, poison-pill helpers, and `IntegrationsPage`.

### When NOT to speak
- `ProjectIntegration` links, per-integration/per-link `Setting` rows, or `SETTING_TREES` -> `settings-attributes`.
- `IntegrationResource` transition rules -> `lib-transitions`.
- `Integration` delegate permissions, `role` / `full`, or `Entitlement` grants -> `permissions-members` / `permissions-roles` / `permissions-rebac`.
- Email client adapters (`createConsoleClient` / `createResendClient`) -> `email-delivery`.

## 2. The domain

### Sibling comparison: choosing an adapter abstraction

| Member | Use when | Not when |
|---|---|---|
| **`resolveAdapterForEnvironmentOrThrow`** | One provider runs per environment (`storage`, `errorReporter`), even if all envs currently share one provider | Consumers choose provider per call/tenant (use direct factories like email) |
| **`makeBroadcastRegistry`** | Multiple independent adapters should all run via `Promise.allSettled` | Single-provider selection |
| **Direct factory (`createResendClient`)** | Provider varies per tenant/request at runtime | Fixed per-environment infrastructure |
| *Nothing needed* | Wrapping a library that will never swap implementations | Infrastructure seam |

### Integration invariants
- `Integration.configuration` is validated by `validateIntegrationConfiguration` against `@inixiative/integrations` `integrationConfigurationSchemas`; a provider-less integration rejects any non-null configuration with 422.
- `IntegrationResource` registration validates `kind`, `externalId`, and `metadata` via `validateIntegrationResource` against `findProvider(integration.provider)` (422 if provider doesn't declare an operation for `kind` or schemas fail).
- `INTEGRATION_ONE_PER` enforces at-most-one integration per `'owner'` or `'project'` for providers listed there (checked via `isIntegrationOnePer`).
- `IntegrationResource.status` changes run through `integrationResourceTransitions` (`tracked` <-> `untracked` by a person; `tracked` <-> `missing` by the record's own integration).

## 3. Everything that exists here, by class

### Class `adapters`
- **makeBroadcastRegistry** `packages/shared/src/adapter/broadcast.ts#makeBroadcastRegistry` [primitive] Fan-out adapter registry invoking every registered adapter via `Promise.allSettled` | Say: "broadcast to multiple adapters" | Use: `const reg = makeBroadcastRegistry<Notifier>()` | Reach: `import { makeBroadcastRegistry } from '@template/shared/adapter'`

### Class `integrations`
- **validateIntegrationConfiguration** `apps/api/src/modules/integration/validations/validateIntegrationConfiguration.ts` [helper] Validate `Integration.configuration` against `@inixiative/integrations` | Say: "validate integration configuration JSON" | Use: `validateIntegrationConfiguration(input)` | Reach: `apps/api/src/modules/integration/validations/validateIntegrationConfiguration.ts`
- **validateIntegrationResource** `apps/api/src/modules/integration/validations/validateIntegrationResource.ts` [helper] Validate `IntegrationResource` `kind`, `externalId`, `metadata` against `@inixiative/integrations` catalog | Say: "validate integration resource against catalog" | Use: `validateIntegrationResource(integration, resource)` | Reach: `apps/api/src/modules/integration/validations/validateIntegrationResource.ts`
- **INTEGRATION_ONE_PER / isIntegrationOnePer** `packages/shared/src/integrations/integrationOnePer.ts` [primitive] Declare and check one-per-owner / one-per-project provider caps | Say: "allow only one integration of this provider per owner or project" | Use: `isIntegrationOnePer(provider, 'owner')` | Reach: `import { INTEGRATION_ONE_PER, isIntegrationOnePer } from '@template/shared/integrations/integrationOnePer'`
- **createIntegration / poisonIntegrationRecord / isIntegrationRecordPoisoned** `apps/api/src/modules/integration/services/` [primitive] Integration creation (with optional initial entitlements) and poison-pill helpers | Say: "create an integration", "poison a failing integration record" | Use: `await createIntegration(...)` | Reach: `apps/api/src/modules/integration/services/createIntegration.ts`

## 4. The specifics, in full

# Adapter Modules

<!-- toc:start -->

## Contents

- [What an adapter module is](#what-an-adapter-module-is)
- [Module layout](#module-layout)
- [Adapter primitives](#adapter-primitives)
  - [resolveAdapterForEnvironmentOrThrow — pick-one per environment](#resolveadapterforenvironmentorthrow--pick-one-per-environment)
  - [makeBroadcastRegistry — fan-out across providers](#makebroadcastregistry--fan-out-across-providers)
  - [makeAdapterRegistry — named map](#makeadapterregistry--named-map)
- [Naming conventions](#naming-conventions)
- [Existing examples](#existing-examples)
- [When to create a new adapter module](#when-to-create-a-new-adapter-module)
- [What NOT to do](#what-not-to-do)

<!-- toc:end -->

---

Any module that wraps an **external service** (storage, email, error reporting, etc.) follows the **adapter pattern** documented here. The pattern keeps provider choice swappable, application code provider-ignorant, and env-aware behavior centralized.

The primitives live in `packages/shared/src/adapter/`. Existing reference implementations: `apps/api/src/lib/errorReporter/`, `apps/api/src/lib/storage/`, `packages/email/src/client/`.

---

## What an adapter module is

An adapter module exposes **one stable interface** to application code, and wraps one or more **provider implementations** behind it. Application code imports the interface — never a provider SDK directly.

Three concerns inside an adapter module:

1. **Interface (`types.ts`)** — what the application expects (e.g. `StorageClient.presignPost`). Provider-agnostic.
2. **Provider(s) (`client/<name>.ts`)** — concrete implementations of the interface (e.g. `createS3Client`). One file per provider.
3. **Wiring (`index.ts`)** — reads env vars, constructs providers, wraps in an adapter primitive, exports the chosen instance.

---

## Module layout

This is the canonical structure. All new adapter modules follow it.

```
<moduleName>/
├── index.ts              # env reads + resolveAdapterForEnvironmentOrThrow → exports the adapter
├── types.ts              # The interface (role-based name: ErrorReporter, StorageClient, EmailClient)
└── client/
    ├── <provider1>.ts    # createXClient(config) — implements the interface
    └── <provider2>.ts    # createYClient(config) — alternate provider
```

Why `client/` as a subfolder:
- Pre-creates the seam for additional providers without restructuring.
- Single-provider modules sit in `client/` alone; the pattern doesn't change when a second provider lands.
- Matches `packages/email/src/client/` (the most recently refined example).

---

## Adapter primitives

All in `@template/shared/adapter`. Pick based on selection semantics.

### resolveAdapterForEnvironmentOrThrow — pick-one per environment

Use when: **one provider runs per environment**. The router selects by `process.env.ENVIRONMENT`. This is the default — most adapter modules.

```typescript
import { resolveAdapterForEnvironmentOrThrow } from '@template/shared/adapter';
import { createS3Client } from '#/lib/storage/client/s3';
import type { StorageClient } from '#/lib/storage/types';

const s3 = createS3Client({ /* env-derived config */ });

export const storage = resolveAdapterForEnvironmentOrThrow<StorageClient>({
  prod: s3,
  staging: s3,
  pr: s3,
  default: s3,
});
```

Even with a single provider, route through `resolveAdapterForEnvironmentOrThrow`. The seam exists for future env-divergent behavior (e.g., `test: noopStorage` later) without touching application code.

### makeBroadcastRegistry — fan-out across providers

Use when: **a single operation should hit multiple providers in parallel**. E.g., a message dispatched across all registered communication channels.

```typescript
import { makeBroadcastRegistry } from '@template/shared/adapter';

export const notifierRegistry = makeBroadcastRegistry<NotifierAdapter>();
// Providers register themselves at load:
notifierRegistry.register('email', emailNotifier);
notifierRegistry.register('webhook', webhookNotifier);
// Caller: notifierRegistry.broadcast(...) → all providers run via Promise.allSettled
```

Storage is not a fan-out concern — never use `makeBroadcastRegistry` for storage.

### makeAdapterRegistry — named map

Use when: **caller explicitly picks which provider** by name (not env-derived). Rare. See `packages/shared/src/adapter/registry.ts`.

---

## Naming conventions

| Element | Convention | Examples |
|---|---|---|
| Module folder | camelCase, role-suffixed | `errorReporter/`, `storage/`, `email/client/` |
| Interface type | Role-based, PascalCase | `ErrorReporter`, `StorageClient`, `EmailClient` |
| Provider factory | `create<Provider><Role>` | `createS3Client`, `createResendClient`, `createConsoleReporter` |
| Exported adapter | Module name (no role suffix) | `errorReporter`, `storage` |
| Module-level singleton | `__` prefix | `let __client: S3Client \| null = null` |

The `__` prefix is the template-wide convention for **internal/private** items (see [NAMING.md](NAMING.md#underscore-prefix)). Never use a single `_` prefix for private — single `_` means "unused" in this codebase.

---

## Existing examples

| Module | Path | Primitive | Providers |
|---|---|---|---|
| Error reporting | `apps/api/src/lib/errorReporter/` | `resolveAdapterForEnvironmentOrThrow` | console, sentry |
| Storage | `apps/api/src/lib/storage/` | `resolveAdapterForEnvironmentOrThrow` | s3 (only) |
| Email | `packages/email/src/client/` | direct factory | console, resend |

Email uses a direct factory (`createConsoleClient`/`createResendClient`) instead of `resolveAdapterForEnvironmentOrThrow` because consumers pick the provider explicitly per email (different tenant orgs can have different API keys). Storage and errorReporter pick once per environment — hence the router.

---

## When to create a new adapter module

Wrap behind an adapter if any of the following:
- The thing talks to an **external service** (SaaS API, cloud SDK, third-party network resource)
- The implementation might **change per environment** (prod vs local vs test)
- You'd want to **mock it cleanly in tests**
- Another provider for the same role is plausible within 12 months

If none apply, skip the abstraction — just import the library directly. Adapters cost reading-cost; only pay it when there's a real swap concern.

---

## What NOT to do

- **Don't bake env reads into provider files.** Env vars belong in the module's `index.ts` only. Providers receive a typed config object.
- **Don't return a direct provider from `index.ts`.** Wrap through `resolveAdapterForEnvironmentOrThrow` for env-keyed selection, even if all envs map to the same provider today. The seam is the point.
- **Don't add a `noop` adapter as a registered provider.** Mocks belong at the interface level via `vi.mock()`. A `noop` adapter in the production registry is dishonest — production code could accidentally select it.
- **Don't include auth/permission logic in adapters.** Adapters are mechanical — they sign URLs, send bytes, talk to APIs. Policy (who can call what) lives at the route/middleware layer where permix is wired.
- **Don't use a `Map<config, client>` singleton when there's only one config.** That pattern (see `packages/email/src/client/resend.ts`) exists because email supports per-tenant API keys. For single-config adapters (storage, errorReporter), a plain `let __client = null` module-level singleton is correct.
- **Don't mix concerns into a single file.** Interface in `types.ts`, providers in `client/`, wiring in `index.ts`. Three files minimum, even for a single-provider module.

### 4b. Code entries

- **IntegrationOnePerScope** `packages/shared/src/integrations/integrationOnePer.ts#IntegrationOnePerScope` export type IntegrationOnePerScope = 'owner' | 'project';
- **INTEGRATION_ONE_PER** `packages/shared/src/integrations/integrationOnePer.ts#INTEGRATION_ONE_PER` export const INTEGRATION_ONE_PER: Partial<Record<Provider, readonly IntegrationOnePerScope[]>> = {
- **isIntegrationOnePer** `packages/shared/src/integrations/integrationOnePer.ts#isIntegrationOnePer` export const isIntegrationOnePer = (
- **DEFAULT_INTEGRATION_FAMILIES** `packages/shared/src/integrations/defaultIntegrationFamilies.ts#DEFAULT_INTEGRATION_FAMILIES` export const DEFAULT_INTEGRATION_FAMILIES: IntegrationFamilyKey[] = [

### 4a. Doc sections

- `docs/claude/ADAPTERS.md`: What an adapter module is; Module layout; Adapter primitives › resolveAdapterForEnvironment — pick-one per environment; Adapter primitives › makeBroadcastRegistry — fan-out across providers; Adapter primitives › makeAdapterRegistry — named map; Naming conventions; Existing examples; When to create a new adapter module; What NOT to do

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § What an adapter module is

#### What an adapter module is

An adapter module exposes **one stable interface** to application code, and wraps one or more **provider implementations** behind it. Application code imports the interface — never a provider SDK directly.

Three concerns inside an adapter module:

1. **Interface (`types.ts`)** — what the application expects (e.g. `StorageClient.presignPost`). Provider-agnostic.
2. **Provider(s) (`client/<name>.ts`)** — concrete implementations of the interface (e.g. `createS3Client`). One file per provider.
3. **Wiring (`index.ts`)** — reads env vars, constructs providers, wraps in an adapter primitive, exports the chosen instance.

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Module layout

#### Module layout

This is the canonical structure. All new adapter modules follow it.

```
<moduleName>/
├── index.ts              # env reads + resolveAdapterForEnvironment → exports the adapter
├── types.ts              # The interface (role-based name: ErrorReporter, StorageClient, EmailClient)
└── client/
    ├── <provider1>.ts    # createXClient(config) — implements the interface
    └── <provider2>.ts    # createYClient(config) — alternate provider
```

Why `client/` as a subfolder:
- Pre-creates the seam for additional providers without restructuring.
- Single-provider modules sit in `client/` alone; the pattern doesn't change when a second provider lands.
- Matches `packages/email/src/client/` (the most recently refined example).

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Adapter primitives › resolveAdapterForEnvironment — pick-one per environment

##### resolveAdapterForEnvironment — pick-one per environment

Use when: **one provider runs per environment**. The router selects by `process.env.ENVIRONMENT`. This is the default — most adapter modules.

```typescript
import { resolveAdapterForEnvironment } from '@template/shared/adapter';
import { createS3Client } from '#/lib/storage/client/s3';
import type { StorageClient } from '#/lib/storage/types';

const s3 = createS3Client({ /* env-derived config */ });

export const storage = resolveAdapterForEnvironment<StorageClient>({
  prod: s3,
  staging: s3,
  pr: s3,
  default: s3,
});
```

Even with a single provider, route through `resolveAdapterForEnvironment`. The seam exists for future env-divergent behavior (e.g., `test: noopStorage` later) without touching application code.

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Adapter primitives › makeBroadcastRegistry — fan-out across providers

##### makeBroadcastRegistry — fan-out across providers

Use when: **a single operation should hit multiple providers in parallel**. E.g., a message dispatched across all registered communication channels.

```typescript
import { makeBroadcastRegistry } from '@template/shared/adapter';

export const notifierRegistry = makeBroadcastRegistry<NotifierAdapter>();
// Providers register themselves at load:
notifierRegistry.register('email', emailNotifier);
notifierRegistry.register('webhook', webhookNotifier);
// Caller: notifierRegistry.broadcast(...) → all providers run via Promise.allSettled
```

Storage is not a fan-out concern — never use `makeBroadcastRegistry` for storage.

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Adapter primitives › makeAdapterRegistry — named map

##### makeAdapterRegistry — named map

Use when: **caller explicitly picks which provider** by name (not env-derived). Rare. See `packages/shared/src/adapter/registry.ts`.

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Naming conventions

#### Naming conventions

| Element | Convention | Examples |
|---|---|---|
| Module folder | camelCase, role-suffixed | `errorReporter/`, `storage/`, `email/client/` |
| Interface type | Role-based, PascalCase | `ErrorReporter`, `StorageClient`, `EmailClient` |
| Provider factory | `create<Provider><Role>` | `createS3Client`, `createResendClient`, `createConsoleReporter` |
| Exported adapter | Module name (no role suffix) | `errorReporter`, `storage` |
| Module-level singleton | `__` prefix | `let __client: S3Client \| null = null` |

The `__` prefix is the template-wide convention for **internal/private** items (see [NAMING.md](NAMING.md#underscore-prefix)). Never use a single `_` prefix for private — single `_` means "unused" in this codebase.

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § Existing examples

#### Existing examples

| Module | Path | Primitive | Providers |
|---|---|---|---|
| Error reporting | `apps/api/src/lib/errorReporter/` | `resolveAdapterForEnvironment` | console, sentry |
| Storage | `apps/api/src/lib/storage/` | `resolveAdapterForEnvironment` | s3 (only) |
| Email | `packages/email/src/client/` | direct factory | console, resend |

**Storage credentials.** `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` open both buckets. When the user bucket has its own key pair (Railway can issue one per bucket), set `STORAGE_USER_ACCESS_KEY_ID` / `STORAGE_USER_SECRET_ACCESS_KEY` too: the user bucket then uses them, and a copy between the buckets streams the object through (read with one pair, write with the other) because S3's server-side copy runs as one credential. Set both or neither. Init's Railway Buckets setup stores the user pair only when Railway's keys for the two buckets differ.

Email uses a direct factory (`createConsoleClient`/`createResendClient`) instead of `resolveAdapterForEnvironment` because consumers pick the provider explicitly per email (different tenant orgs can have different API keys). Storage and errorReporter pick once per environment — hence the router.

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § When to create a new adapter module

#### When to create a new adapter module

Wrap behind an adapter if any of the following:
- The thing talks to an **external service** (SaaS API, cloud SDK, third-party network resource)
- The implementation might **change per environment** (prod vs local vs test)
- You'd want to **mock it cleanly in tests**
- Another provider for the same role is plausible within 12 months

If none apply, skip the abstraction — just import the library directly. Adapters cost reading-cost; only pay it when there's a real swap concern.

---

<!-- unit doc:docs/claude/ADAPTERS.md -->
**Source:** `docs/claude/ADAPTERS.md` § What NOT to do

#### What NOT to do

- **Don't bake env reads into provider files.** Env vars belong in the module's `index.ts` only. Providers receive a typed config object.
- **Don't return a direct provider from `index.ts`.** Wrap through `resolveAdapterForEnvironment` for env-keyed selection, even if all envs map to the same provider today. The seam is the point.
- **Don't add a `noop` adapter as a registered provider.** Mocks belong at the interface level via `vi.mock()`. A `noop` adapter in the production registry is dishonest — production code could accidentally select it.
- **Don't include auth/permission logic in adapters.** Adapters are mechanical — they sign URLs, send bytes, talk to APIs. Policy (who can call what) lives at the route/middleware layer where permix is wired.
- **Don't use a `Map<config, client>` singleton when there's only one config.** That pattern (see `packages/email/src/client/resend.ts`) exists because email supports per-tenant API keys. For single-config adapters (errorReporter), a plain `let __client = null` module-level singleton is correct. Storage builds its clients once, in `apps/api/src/lib/storage/index.ts`, because it may hold one per bucket (below).
- **Don't mix concerns into a single file.** Interface in `types.ts`, providers in `client/`, wiring in `index.ts`. Three files minimum, even for a single-provider module.

### 4b. Code entries

- **AdapterRegistry** `packages/shared/src/adapter/registry.ts#AdapterRegistry` export type AdapterRegistry<A> = {
- **makeAdapterRegistry** `packages/shared/src/adapter/registry.ts#makeAdapterRegistry` export const makeAdapterRegistry = <A>(): AdapterRegistry<A> => {
- **createIntegration** `apps/api/src/modules/integration/services/createIntegration.ts#createIntegration` export const createIntegration = (

### 4b. Code entries

- **integrationProviders** `packages/ui/src/lib/integrationProviders.ts#integrationProviders` export const integrationProviders: Record<IntegrationProvider, IntegrationProviderEntry> = {
- **customIntegration** `packages/ui/src/lib/integrationProviders.ts#customIntegration` const customIntegration = { label: 'Custom', icon: 'lucide:puzzle' };
- **integrationProviderEntry** `packages/ui/src/lib/integrationProviders.ts#integrationProviderEntry` export const integrationProviderEntry = (provider: IntegrationProvider | null) =>
- **integrationProviderLabel** `packages/ui/src/lib/integrationProviders.ts#integrationProviderLabel` export const integrationProviderLabel = (provider?: string | null): string | null => {

### 4b. Code entries

- **registerDefaultIntegrationFamiliesHook** `apps/api/src/hooks/defaultIntegrationFamilies/hook.ts#registerDefaultIntegrationFamiliesHook` export const registerDefaultIntegrationFamiliesHook = () => {
- **registerIntegrationFamilyMembershipHook** `apps/api/src/hooks/integrationFamilyMembership/hook.ts#registerIntegrationFamilyMembershipHook` export const registerIntegrationFamilyMembershipHook = () => {
- **isIntegrationRecordPoisoned** `apps/api/src/modules/integration/services/isIntegrationRecordPoisoned.ts#isIntegrationRecordPoisoned` export const isIntegrationRecordPoisoned = async (input: {
