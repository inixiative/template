# Template

> One of the [inixiative](https://www.inixiative.com) building blocks. Stop rediscovering what you need to build. See [all the projects](https://github.com/inixiative).

**An open-source full-stack TypeScript SaaS monorepo you fork and own: Bun, Hono, Prisma 7 on PostgreSQL, Redis/BullMQ, and React 19 with TanStack Router, wired end to end with the inixiative data, rules, authorization, and UI packages.**

Full-stack monorepo with `api`, `web`, `admin`, and `superadmin` apps, shared packages (`db`, `permissions`, `shared`, `sdk`, `ui`, `email`), OpenAPI 3.1 route modules, split Prisma models, and self-tested CI architecture rules. MIT licensed.

[Compare subsystems](./COMPARISONS.md) | [Feature catalog](./FEATURES.md) | [Developer guide](./docs/claude/DEVELOPER.md) | [AI entrypoint](./AI/ENTRYPOINT.md)

## Quick start

Prerequisites: **Bun `1.4.4`** (enforced by [`scripts/setup/check-prereqs.sh`](./scripts/setup/check-prereqs.sh) against `engines.bun` in [`package.json`](./package.json)) and **Docker Desktop** (for local PostgreSQL, Redis, and MinIO in [`docker-compose.yml`](./docker-compose.yml)).

```bash
bun run setup   # verify prereqs, sync .env*, install deps, start Docker, generate Prisma client, model/field metadata (prismaMap.gen.ts), and Zod schemas, push + seed DB
bun run local   # start Docker services, API, BullMQ worker, and web/admin/superadmin Vite dev servers
bun run check   # run the full check pipeline: lint, typecheck, tests, build, and CI architecture rules
```

Starting a new product from this repository? Run `bun run init` (interactive CLI) or `bun run init:agent` (non-interactive) to rename the project, configure environments, and provision hosting. See [`docs/claude/SETUP.md`](./docs/claude/SETUP.md) for prerequisites, environment variables, and forking steps.

## Workspace map

| Workspace | Package | Responsibility |
| --- | --- | --- |
| [`apps/api`](./apps/api/package.json) | `api` | Hono HTTP API (`@hono/zod-openapi`), BullMQ background worker, BetterAuth + bearer token auth, WebSockets, and OpenAPI 3.1 route modules under [`apps/api/src/modules/`](./apps/api/src/modules/). |
| [`apps/web`](./apps/web/package.json) | `web` | Consumer and end-user React 19 + TanStack Router app with Personal, Organization, and Space context switching. |
| [`apps/admin`](./apps/admin/package.json) | `admin` | Provider and operator app (Personal, Organization, and Space contexts) sharing `@template/ui`, `@template/sdk`, and the same Zustand store. |
| [`apps/superadmin`](./apps/superadmin/package.json) | `superadmin` | Platform operations app locked to platform-superadmin context (`<AppShell lockedContext>`). |
| [`packages/db`](./packages/db/package.json) | `@template/db` | Scoped Prisma 7 client (`@prisma/adapter-pg`), split per-model Prisma schema files, generated field map (`prismaMap.gen.ts`, describing every model's columns, relations, and enums) and Zod codegen, soft-delete scoping and cascades, mutation lifecycle hooks, transactional Redis cache overlay, and polymorphic owner registries (declaring which FK column belongs to each owner kind). |
| [`packages/permissions`](./packages/permissions/package.json) | `@template/permissions` | Role-, relationship-, attribute-, and rule-based access control (RBAC/ReBAC/ABAC/RuBAC) schema, role hierarchy, standard and resource actions, stored grant helpers (entitlements), and state-machine transitions. |
| [`packages/shared`](./packages/shared/package.json) | `@template/shared` | Bracket-notation query serializer and operator vocabulary, batch request reference substitution, structured error catalog, Pino logger, OpenTelemetry helpers, and shared schemas. |
| [`packages/sdk`](./packages/sdk/package.json) | `@template/sdk` | OpenAPI 3.1 generated Fetch client and TanStack Query options (`@hey-api/openapi-ts`), plus hand-written query-narrowing lens and batch helpers. |
| [`packages/ui`](./packages/ui/package.json) | `@template/ui` | Shared Ariakit + Tailwind CSS v4 components, `AppShell`, auth/permission guards, modular Zustand store (auth, tenant, permissions, navigation, UI, editors, query/WebSocket), shared pages, and rules-builder controls. |
| [`packages/email`](./packages/email/package.json) | `@template/email` | MJML email templates, Resend delivery client, preflight validation, targeting rules, and VCR-recorded tests. |

## Core architecture

The snippets below trace one concrete resource from database table to HTTP response: an **Organization** creating a **WebhookSubscription**.

### False-polymorphic owners with real foreign keys

Polymorphic tables in PostgreSQL often trade away referential integrity for an untyped `(ownerType, ownerId)` pair. Template keeps real foreign keys and `ON DELETE CASCADE` by pairing one discriminator enum (`ownerModel`) with one nullable typed foreign key per owner model, plus partial unique indexes (excerpt from [`packages/db/prisma/schema/webhookSubscription.prisma`](./packages/db/prisma/schema/webhookSubscription.prisma)):

```prisma
model WebhookSubscription {
  id             String            @id @default(dbgenerated("uuidv7()")) @db.VarChar(36)
  resourceModel  WebhookModel
  url            String
  ownerModel     WebhookOwnerModel
  userId         String?           @db.VarChar(36)
  organizationId String?           @db.VarChar(36)
  spaceId        String?           @db.VarChar(36)

  user         User?         @relation(fields: [userId], references: [id], onDelete: Cascade)
  organization Organization? @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  space        Space?        @relation(fields: [spaceId], references: [id], onDelete: Cascade)

  @@unique([userId, resourceModel, url], where: { userId: { not: null } })
  @@unique([organizationId, resourceModel, url], where: { organizationId: { not: null } })
  @@unique([spaceId, resourceModel, url], where: { spaceId: { not: null } })
}
```

- **`id` (`dbgenerated("uuidv7()")`, `@db.VarChar(36)`):** PostgreSQL-generated, time-ordered UUIDv7 primary keys stored as 36-character strings and enforced across models by [`scripts/ci/rules/uuidv7-ids.sh`](./scripts/ci/rules/uuidv7-ids.sh).
- **`resourceModel` (`WebhookModel`):** Which model's change events the subscription receives (the enum currently holds `CustomerRelationship`).
- **`ownerModel` + nullable typed FKs:** `WebhookOwnerModel` is `User | Organization | Space`. Only the matching FK is populated for a given row.
- **Partial `@@unique` indexes:** Each owner FK gets a unique index limited to rows where that FK is set (`where: { <fk>: { not: null } }`). It enforces one subscription per owner, resource model, and URL, and doubles as the lookup index for that owner column.

Every polymorphic axis is declared once in [`packages/db/src/registries/falsePolymorphism.ts`](./packages/db/src/registries/falsePolymorphism.ts) (`PolymorphismRegistry`):

```ts
WebhookSubscription: {
  axes: [
    {
      field: 'ownerModel',
      fkMap: {
        User: ['userId'],
        Organization: ['organizationId'],
        Space: ['spaceId'],
      },
    },
  ],
},
```

- **`axes`, `field`, and `fkMap`:** `axes` is a list because one model can have multiple polymorphic sides (for example, `RuleReference` has both `sourceModel` and `targetModel`). `field` names the discriminator column, and each `fkMap` value is a list of required FK columns because composite owner arms need more than one column (for example, `OrganizationUser` uses `['organizationId', 'userId']`). Write hooks in [`apps/api/src/hooks/falsePolymorphism/`](./apps/api/src/hooks/falsePolymorphism/) reject mismatched or missing FKs, and [`apps/api/src/hooks/immutableFields/registry.ts`](./apps/api/src/hooks/immutableFields/registry.ts) prevents changing `ownerModel` after insert.

### Declarative ReBAC, ABAC, and RuBAC schema

Authorization rules live in one serializable map (excerpt from [`packages/permissions/src/rebac/schema.ts`](./packages/permissions/src/rebac/schema.ts)) instead of role checks scattered across controllers:

```ts
'db:Organization': {
  actions: {
    own: null,
    manage: 'own',
    operate: 'manage',
    read: 'operate',
    create: actorIsUserOrDelegateOfUser,
    delete: { all: [actorIsUser, 'own'] },
  },
},
'db:Space': {
  actions: {
    own: { rel: 'organization', action: 'own' },
    manage: 'own',
    operate: 'manage',
    read: 'operate',
  },
},
// ...
'db:WebhookSubscription': { actions: { ...ownerActions(), create: 'operate' } },
```

- **`db:` resource prefix:** Every resource key is written `<fieldMap>:<Model>`. `db:` refers to the generated Prisma field map (`prismaMap`) and `actor:` refers to the actor map, both registered in [`packages/db/src/schemaMap.ts`](./packages/db/src/schemaMap.ts).
- **`own: null` and action implication (`manage: 'own'`):** `own: null` means nothing implies `own`: the caller must hold it directly, through a role on the organization or a stored grant row (an entitlement). A string value names the action that implies this one: `manage: 'own'` means anyone who can `own` can also `manage`, so `own` covers `manage`, `operate`, and `read`.
- **`{ rel: 'organization', action: 'own' }`:** Relationship walk (ReBAC) across a Prisma relation edge to evaluate ownership on the parent record, so organization owners inherit space ownership automatically.
- **`actorIsUser` and `actorIsUserOrDelegateOfUser`:** Attribute- and rule-based (ABAC/RuBAC) predicates defined in [`packages/permissions/src/rebac/rebacSchemaRules.ts`](./packages/permissions/src/rebac/rebacSchemaRules.ts). These rules read the `actor` field map ([`packages/db/src/schemaMap.ts`](./packages/db/src/schemaMap.ts)), which describes who is making the request (a signed-in `User` or an API `Token`) and is passed in with each check rather than loaded from the database. Deleting an organization requires a signed-in user (`actorIsUser`) who also holds `own`; creating one allows a signed-in user or an API token owned by a user (`actorIsUserOrDelegateOfUser`).
- **`all` and `any`:** `@inixiative/json-rules` combinators (`all` requires every rule in the list to pass; `any` requires at least one).
- **`ownerActions()`:** Helper in [`packages/permissions/src/rebac/rebacSchemaRules.ts`](./packages/permissions/src/rebac/rebacSchemaRules.ts) that expands `own`, `manage`, `operate`, and `read` across `{ any: [{ rel: 'user', action }, { rel: 'organization', action }, { rel: 'space', action }] }`; each action also inherits from the one above it (`own` -> `manage` -> `operate` -> `read`), as in `db:Organization`. Setting `create: 'operate'` means anyone who can `operate` the owning `User`, `Organization`, or `Space` can create its webhook subscription.

State-machine rules sit beside the permission schema in [`packages/permissions/src/transitions/`](./packages/permissions/src/transitions/) (for example [`fileVersionTransitions.ts`](./packages/permissions/src/transitions/fileVersionTransitions.ts)), combining `@inixiative/transitions` state predicates with the same permission action names. See [`docs/claude/PERMISSIONS.md`](./docs/claude/PERMISSIONS.md).

### Declarative route templates and spec-validated controllers

Every module endpoint under [`apps/api/src/modules/`](./apps/api/src/modules/) (outside BetterAuth's `/auth/*` handler and top-level utility routes in [`apps/api/src/routes/`](./apps/api/src/routes/)) is a route + controller pair built from [`apps/api/src/lib/routeTemplates/`](./apps/api/src/lib/routeTemplates/) and [`apps/api/src/lib/utils/makeController.ts`](./apps/api/src/lib/utils/makeController.ts). Below is the route and controller (minus the `@atlas` file header) for `POST /organizations/{id}/webhookSubscriptions` ([route](./apps/api/src/modules/organization/routes/organizationCreateWebhookSubscription.ts), [controller](./apps/api/src/modules/organization/controllers/organizationCreateWebhookSubscription.ts)):

```ts
// apps/api/src/modules/organization/routes/organizationCreateWebhookSubscription.ts
import { createRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  webhookSubscriptionCreateBodySchema,
  webhookSubscriptionReadResponseSchema,
} from '#/modules/webhookSubscription/schemas/webhookSubscriptionSchemas';

export const organizationCreateWebhookSubscriptionRoute = createRoute({
  model: Modules.organization,
  submodel: Modules.webhookSubscription,
  bodySchema: webhookSubscriptionCreateBodySchema,
  responseSchema: webhookSubscriptionReadResponseSchema,
  submodelPermission: 'create',
});
```

```ts
// apps/api/src/modules/organization/controllers/organizationCreateWebhookSubscription.ts
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationCreateWebhookSubscriptionRoute } from '#/modules/organization/routes/organizationCreateWebhookSubscription';

export const organizationCreateWebhookSubscriptionController = makeController(
  organizationCreateWebhookSubscriptionRoute,
  async (c, respond) => {
    const org = contextResource<'organization'>(c);
    const body = c.req.valid('json');

    const subscription = await db.webhookSubscription.create({
      data: {
        ...body,
        ownerModel: 'Organization',
        organizationId: org.id,
      },
    });

    return respond.created(subscription);
  },
);
```

- **`#/` and `Modules`:** `#/` is the `apps/api` local import alias; `Modules` ([`apps/api/src/modules/modules.ts`](./apps/api/src/modules/modules.ts)) is the registry of singular module names that `createRoute` turns into the URL path and OpenAPI tags.
- **`createRoute({ model, submodel, submodelPermission })`:** Derives the OpenAPI path, tags, `operationId` (`organizationCreateWebhookSubscription`), request/response schemas, and authorization middleware. `submodelPermission: 'create'` loads the parent `Organization` and has `makeController` build an unsaved pseudo record for the new `WebhookSubscription` carrying the validated body with `ownerModel: 'Organization'` and the parent's `organizationId` written over it, so `db:WebhookSubscription.create` can be checked before the row exists.
- **`webhookSubscriptionCreateBodySchema` / `webhookSubscriptionReadResponseSchema`:** Derived from the generated Prisma Zod schemas (`WebhookSubscriptionScalarInputSchema.pick({ resourceModel: true, url: true })` and `WebhookSubscriptionScalarSchema`) in [`webhookSubscriptionSchemas.ts`](./apps/api/src/modules/webhookSubscription/schemas/webhookSubscriptionSchemas.ts).
- **`makeController(route, handler)`:** Passes the Hono request context `c` and only the status responders the route declared (`respond.created` here; calling an undeclared status fails TypeScript compilation), then validates the outgoing payload against `responseSchema` at runtime. Used across all module route controllers in `apps/api/src/`.
- **`contextResource<'organization'>(c)` and `c.req.valid('json')`:** `contextResource` reads the parent `Organization` already loaded by route middleware; `makeController` checks `create` before the handler runs, and `c.req.valid('json')` returns the request body validated against `bodySchema`.
- **`db`:** The one Prisma client ([`packages/db/src/client.ts`](./packages/db/src/client.ts)), imported wherever it is used. It finds the open transaction by itself; its writes run `before`/`after` hooks (writing audit logs in the same transaction and queuing webhooks on commit) and its reads skip soft-deleted rows; see [`docs/claude/HOOKS.md`](./docs/claude/HOOKS.md) and [`docs/claude/DATABASE.md`](./docs/claude/DATABASE.md).

Other request-layer primitives wired across the API: structured errors via [`makeError`](./apps/api/src/lib/errors/makeError.ts) ([`docs/claude/ERRORS.md`](./docs/claude/ERRORS.md)), bracket-notation filtering and pagination (`?searchFields[email][contains]=@example.com`; [`docs/claude/API_ROUTES.md`](./docs/claude/API_ROUTES.md)), batch requests ([`docs/claude/BATCH.md`](./docs/claude/BATCH.md)), WebSockets ([`docs/claude/WEBSOCKETS.md`](./docs/claude/WEBSOCKETS.md)), and field-level encryption with key rotation ([`docs/claude/ENCRYPTION.md`](./docs/claude/ENCRYPTION.md)).

### Database lifecycle, worktree slots, and CI architecture rules

- **Pre-launch push vs. post-launch migrations:** `launched` in [`project.config.ts`](./project.config.ts) gates schema delivery. Before launch (`launched: false`), `bun run db:generate && bun run db:push` (or `bun run db:push:dev` in a worktree) updates disposable dev databases. At launch, the init script's Launch step runs `bun run db:baseline` to write `0_init`, marks it applied on each deployed database, and sets `launched: true`. All subsequent schema changes go through committed migrations via `bun run db:migrate` and `bun run db:deploy` ([`docs/claude/DATABASE.md`](./docs/claude/DATABASE.md#schema-changes-push-before-launch-migrations-after)).
- **Isolated worktree slots:** Parallel branches run in isolated slot environments managed by [`scripts/worktree/`](./scripts/worktree/) rather than raw `git worktree`:

```bash
bun run worktree:create main feature/my-feature   # allocates a slot: ports, .env*, Postgres DBs, MinIO buckets, deps, schema push
bun run worktree:create main docs-fix --skip-db   # edit-only worktree without Docker, DBs, or buckets
bun run worktree:list                             # show active slots and ports
bun run worktree:destroy feature-my-feature       # tear down worktree, slot DBs, and buckets (slashes -> dashes)
```

- **Full checks and CI architecture rules:** `bun run check` runs `check:all` ([`scripts/check/runCheckAll.ts`](./scripts/check/runCheckAll.ts)), executing codegen and test DB push once, then running DB tests (`packages/db`, `packages/email`, sharded `apps/api`) in parallel with Biome lint (`bun run lint`), TypeScript checks, unit and frontend tests, full workspace builds, and self-tested architectural rules in [`scripts/ci/rules/`](./scripts/ci/rules/) (such as `controllers-use-make-controller.sh`, `no-db-params.sh`, `no-manual-deleted-at-null.sh`, `no-manual-permission-middleware.sh`, `no-raw-transaction.sh`, and `openapi-path-params.sh`). Every CI rule ships with pass/fail fixtures verified via `bash scripts/ci/run-ci-rules.sh --test`.

## How the building blocks compose

One Prisma schema, through the artifacts `bun run db:generate` emits from it, drives the backend, authorization engine, query layer, SDK, and email-targeting rule surface without hand-maintained copies:

1. `bun run db:generate` runs `prisma generate`, then `field-map generate` (`@inixiative/field-map`) to emit `packages/db/src/generated/prismaMap.gen.ts`, plus Zod scalar schemas.
2. [`packages/db/src/schemaMap.ts`](./packages/db/src/schemaMap.ts) pairs `prismaMap` with `PolymorphismRegistry` and the `actor` field map (`Acting.model`, which records whether a `User` or a `Token` is making the request; `Clock.now`, the request time that rules compare against; and the `User`/`Token` columns minus sensitive fields), feeding [`packages/permissions/src/rebac/schema.ts`](./packages/permissions/src/rebac/schema.ts) (the `@template/permissions` schema, checked by `@inixiative/permissions`).
3. `@inixiative/json-rules` compiles rules into Prisma `where` clauses (`toPrisma`) in two places: route query lenses (json-rules conditions narrowing which rows a route returns) in paginated lists ([`applyFilterLensWheresToPrismaWhere.ts`](./apps/api/src/lib/prisma/applyFilterLensWheresToPrismaWhere.ts); [`docs/claude/API_ROUTES.md`](./docs/claude/API_ROUTES.md#lens-wheres)), and per-row permission filters on lists that need them ([`admittedRecordsWhere.ts`](./apps/api/src/lib/prisma/admittedRecordsWhere.ts)).
4. Route templates in [`apps/api/src/lib/routeTemplates/`](./apps/api/src/lib/routeTemplates/) enforce permissions, validate requests and responses, and emit OpenAPI 3.1 (`bun run generate:sdk`) to regenerate `@template/sdk`; controllers and services for models with declared transitions (file versions, integration resources, member roles) call [`assertTransition`](./apps/api/src/lib/permissions/assertTransition.ts) (`@inixiative/transitions`) before writing.
5. [`packages/email/src/rules/emailLens.ts`](./packages/email/src/rules/emailLens.ts) trims `prismaMap` down to the fields an email-targeting rule may read and hands `@inixiative/rules-builder` the fields and operators the editor offers; `@template/ui` consumes `@template/sdk` and exports [`RuleBuilder.tsx`](./packages/ui/src/components/rules/condition/RuleBuilder.tsx) (wrapping `@inixiative/rules-builder`'s `useRuleBuilder` hook) for apps to mount.

Every `@inixiative/*` package installed across `package.json`, `apps/*/package.json`, and `packages/*/package.json`:

| Package | Declared in | Role |
| --- | --- | --- |
| [`@inixiative/field-map`](https://github.com/inixiative/field-map) | `api`, `db`, `email`, `permissions`, `sdk`, `shared` | Generates `prismaMap.gen.ts` from the Prisma client; supplies column, relation, and enum metadata. |
| [`@inixiative/json-rules`](https://github.com/inixiative/json-rules) | root, `api`, `db`, `email`, `sdk`, `shared` | Serializable condition AST evaluated in memory or compiled to Prisma `where` and SQL predicates. |
| [`@inixiative/permissions`](https://github.com/inixiative/permissions) | `db`, `permissions` | In-process RBAC, ABAC, ReBAC, and RuBAC checks, anchored entitlements, hydration, and reflection. |
| [`@inixiative/transitions`](https://github.com/inixiative/transitions) | `api`, `permissions` | Declarative state-transition rules pairing current-state, next-state, and permission checks. |
| [`@inixiative/rules-builder`](https://github.com/inixiative/rules-builder) | `email`, `ui` | Schema-constrained rule editor primitives for segments, rules, and targeting UIs. |
| [`@inixiative/integrations`](https://github.com/inixiative/integrations) | `api`, `shared`, `ui` | Typed third-party provider catalog, resource external-ID schemas, and base-URL validation. |
| [`@inixiative/api-client`](https://www.npmjs.com/package/@inixiative/api-client) & [`@inixiative/infra`](https://github.com/inixiative/infra) | root (`init/`) | Typed HTTP client and Railway, PlanetScale, Vercel, Cloudflare Pages, Resend, and Infisical provisioning tasks. |
| [`@inixiative/vcr`](https://github.com/inixiative/vcr) | root (`init/`), `email` | HTTP and CLI cassette recorder for deterministic external-API tests. |
| [`@inixiative/atlas`](https://github.com/inixiative/atlas) & [`@inixiative/config`](https://github.com/inixiative/config) | root (`devDependencies`) | `@atlas` codebase annotations, doc-freshness checks, shared `tsconfig`, port registry, and bounded check runner. |

## Documentation

Subsystem guides live in [`docs/claude/`](./docs/claude/) (with frontend deep-dives in [`docs/claude/FRONTEND/`](./docs/claude/FRONTEND/)). Key references:

- [Architecture](./docs/claude/ARCHITECTURE.md): request pipeline, write/read data flows, and design rationale.
- [Database](./docs/claude/DATABASE.md): split Prisma 7 schema, migrations, transactions, soft-delete cascades, and registries.
- [API Routes](./docs/claude/API_ROUTES.md) & [Errors](./docs/claude/ERRORS.md): route templates, query-narrowing lens wheres, pagination, bracket queries, and error envelopes.
- [Auth](./docs/claude/AUTH.md) & [Permissions](./docs/claude/PERMISSIONS.md): BetterAuth, bearer tokens, roles, delegates, and ReBAC entitlements.
- [Apps](./docs/claude/APPS.md) & [Frontend](./docs/claude/FRONTEND.md): `web`, `admin`, `superadmin`, TanStack Router, `@template/sdk`, and Zustand slices.
- [Testing](./docs/claude/TESTING.md), [Scripts](./docs/claude/SCRIPTS.md), & [Environments](./docs/claude/ENVIRONMENTS.md): test harnesses, worktrees, CI rules, and Infisical env management.
- [Primitive Vocabulary](https://www.inixiative.com/vocabulary.html): cross-package primitive reference.

## Contributing

Contributions are welcome. Read the [contributing guide](https://github.com/inixiative/.github/blob/main/CONTRIBUTING.md) before you open a pull request. Aron Greenspan and the inixiative project own inixiative. You keep ownership of what you contribute and give them full rights to use it under the contributor agreement.

## License

[MIT](./LICENSE)
