# API Routes

<!-- toc:start -->

## Contents

- [Naming Conventions](#naming-conventions)
- [Route Templates](#route-templates)
  - [Template Args](#template-args)
  - [Examples](#examples)
- [Lens Wheres](#lens-wheres)
  - [How pagination applies them](#how-pagination-applies-them)
- [Controllers](#controllers)
  - [Respond Types](#respond-types)
- [Module Examples](#module-examples)
  - [AuthProvider Module](#authprovider-module)
    - [Module Structure](#module-structure)
    - [Endpoints](#endpoints)
    - [Example: Read Platform Providers (Public)](#example-read-platform-providers-public)
    - [Example: Create Organization Provider (Encrypted)](#example-create-organization-provider-encrypted)
    - [Example: Read Organization Providers (Permission-Aware)](#example-read-organization-providers-permission-aware)
    - [Request/Response Examples](#requestresponse-examples)
    - [Integration with Frontend](#integration-with-frontend)
- [Response Format](#response-format)
  - [Pagination](#pagination)
  - [paginate() Utility](#paginate-utility)
  - [Search & Filtering](#search--filtering)
  - [Route declaration (lens narrowing)](#route-declaration-lens-narrowing)
  - [Per-request scope — bind tokens](#per-request-scope--bind-tokens)
  - [Admin routes](#admin-routes)
  - [Controller — `paginate()` integration](#controller--paginate-integration)
  - [How it works](#how-it-works)
  - [Security](#security)
  - [Bracket Notation Query Parsing](#bracket-notation-query-parsing)
  - [Relation Field Security](#relation-field-security)
  - [OrderBy](#orderby)
- [Frontend Metadata](#frontend-metadata)
  - [OpenAPI surface (Phase 4 work-in-progress)](#openapi-surface-phase-4-work-in-progress)
  - [Extracting Metadata](#extracting-metadata)
  - [Data Config + Filters](#data-config--filters)
- [Error Responses](#error-responses)
- [Complex Operations & HTTP Status](#complex-operations--http-status)
  - [Batch Operations](#batch-operations)
- [Authorization](#authorization)
- [Rate Limits and Middleware](#rate-limits-and-middleware)
- [Schemas](#schemas)
  - [Default: Use ScalarSchema](#default-use-scalarschema)
  - [Inputs from Generated](#inputs-from-generated)
  - [Colocation Rule](#colocation-rule)
  - [Cross-Field Validations](#cross-field-validations)
- [Router Exports](#router-exports)
  - [Info routes](#info-routes)
- [File Organization](#file-organization)
  - [Core (always present)](#core-always-present)
  - [Common Folders (as needed)](#common-folders-as-needed)
  - [Also](#also)

<!-- toc:end -->


---

## Naming Conventions

Pattern: `resourceActionSubresource`

| Type | Example |
|------|---------|
| Create | `userCreate` |
| CreateMany | `userCreateMany` |
| Read | `userRead` |
| ReadMany | `userReadMany` |
| Subresource (plural) | `organizationReadManySpaces` |
| Subresource (singular) | `organizationCreateSpace` |
| Action | `userActivate` |
| Admin | `adminOrganizationReadMany` |

**Naming rules:**
- Resources are **singular**: `user`, `organization`, `inquiry`
- ReadMany subresources use **plural** form: `Spaces`, `Tokens`, `WebhookSubscriptions`
- Single operations use **singular**: `Space`, `Token`

---

## Route Templates

**Always use templates** from `#/lib/routeTemplates` - never raw `createRoute`.

Route paths write parameters the OpenAPI way, `{id}`. `@hono/zod-openapi` converts them to Hono's `:id` when it registers the route, so the spec, the SDK and every reader of the spec see `{id}`, and Hono's runtime (`c.req.routePath`) sees `:id`. The `openapi-path-params` CI rule refuses a `:param` in a route definition, and any parameter other than `{id}` until a route needs one (the rule says how to widen it). The frontend converts back to `:id` in one place, `@template/ui/lib/toRoutePattern`, for telemetry.

```typescript
import { readRoute, createRoute, updateRoute, deleteRoute, actionRoute } from '#/lib/routeTemplates';
```

### Template Args

| Arg | Type | Description |
|-----|------|-------------|
| `model` | Module | Resource name (singular) - **required** |
| `submodel` | Module | Nested resource (e.g., `token` → `/{id}/tokens`) |
| `action` | string | Verb action (e.g., `activate` → `/{id}/activate`) |
| `many` | boolean | List endpoint, or a create-many / delete-many over a submodel collection (affects path, body, operationId) |
| `paginate` | boolean | Add pagination query params (requires `many`) |
| `admin` | boolean | Marks a superadmin-only route (`validateSuperadmin` middleware, `'Admin'` tag, `admin*` operationId) |
| `internal` | boolean | Marks an internal shared-secret route (`validateInternalSecret` middleware, `internal*` operationId) |
| `permission` | Action | Declares a record-level permission check (`validatePermission`), or deferred create authorization in `makeController` for top-level `permission: 'create'` |
| `submodelPermission` | Action | Declares a submodel pseudo-record permission check (`validateSubmodelPermission`, or deferred create authorization in `makeController` for `submodelPermission: 'create'`; requires `submodel`) |
| `authenticated` | `true` | Requires an authenticated user JWT or API token (`validateAuthenticatedMiddleware`, emits `x-authenticated: true`) |
| `public` | `true` | Explicitly marks an intentionally unauthenticated route |
| `selfAuthorized` | SelfAuthorizedRouteId | Marks a route whose controller/service authorizes itself; must match its `operationId` in `modules/selfAuthorizedRoutes/` |
| `forbid` | RouteForbid | Forbids specific credential or transport kinds (`tokens`, `jwt`, `spoof`, `batch`) |
| `rateLimits` | MiddlewareHandler[] | Ordered route-specific rate limiters run after `forbid` and before resource loading / permission checks |
| `requireRecentTwoFactor` | `true` | Requires a fresh `twoFactorVerifiedAt` claim when 2FA is active (`assertRecentTwoFactor`, requires `forbid: { tokens: true }`, emits `x-require-recent-two-factor: true`) |
| `skipId` | boolean | Omit `:id` param from path |
| `bodySchema` | ZodSchema | Request body validation (no object-level `.refine()`; route build throws) |
| `bodyRefinement` / `queryRefinement` / `paramsRefinement` | `(value, ctx) => void` | Cross-field checks on the validated body/query/params, run before the controller; not in OpenAPI/SDK |
| `responseSchema` | ZodSchema | Response shape |
| `query` | ZodSchema | Query params (merged with pagination if enabled) |
| `params` | ZodSchema | Path params (merged with id if not skipped) |
| `sanitizeKeys` | string[] | Keys to strip from body before Prisma |
| `filterLens` | LensNarrowing | Lens narrowing — controls **filter surface** (which fields are searchable, enum value subsets, server-enforced where). NOT response shape — that's `responseSchema`. |

`operationId` is always derived by `buildOperationId` (omitted from `RouteArgs` so callers cannot override it), and `{param}` segments inside `action` are ignored when building the ID.

### Examples

```typescript
// Read single
readRoute({ model: 'user', responseSchema })

// Read many paginated
readRoute({ model: 'user', many: true, paginate: true, responseSchema })

// Create
createRoute({ model: 'user', bodySchema, responseSchema })

// Create many: bodySchema is one item; the body is a non-empty array of them, the 201 an array of responseSchema
createRoute({ model: 'token', submodel: 'entitlement', many: true, bodySchema, responseSchema })
// → POST /{id}/entitlements, operationId tokenCreateManyEntitlements

// Update
updateRoute({ model: 'user', bodySchema, responseSchema })

// Delete
deleteRoute({ model: 'user' })

// Delete many: the body is a JSON array of ids (deleteManyBodySchema), the answer 204
deleteRoute({ model: 'token', submodel: 'entitlement', many: true })
// → DELETE /{id}/entitlements, operationId tokenDeleteManyEntitlements

// Subresource
createRoute({ model: 'organization', submodel: 'token', bodySchema, responseSchema })

// Action
actionRoute({ model: 'user', action: 'activate', bodySchema, responseSchema })

// Action on a subresource collection → POST /{id}/segments/estimateReach
actionRoute({ model: 'space', submodel: 'segment', action: 'estimateReach', bodySchema, responseSchema })

// Admin
readRoute({ model: 'user', many: true, admin: true, responseSchema })
```

---

## Lens Wheres

A lens narrowing can declare a `where` in three places, and they assert three different things.

**Root where** (`root.where`, plus any parent layer's) — a predicate on the root rows themselves: through this lens, the only rows that exist are the ones matching. Its rule may traverse relations (a to-one by path, `organization.name`; a to-many under an array rule, `{ field: 'tokens', arrayOperator: 'any', condition: { field: 'isActive', … } }`), but the traversal qualifies *roots*: "give me Users such that…". It answers **which rows are in the result set**.

**Relation-node where** (`root.relations.<rel>.where`) — a standing condition on that edge: whenever a query traverses this relation, the related rows are scoped by this condition. It says nothing about which roots qualify — a User with zero matching tokens is still in the set. It answers **what the related collection looks like when you traverse to it**. Declared per *path*, not per model: two edges reaching the same model can carry different wheres.

**mapDefaults model where** (`mapDefaults.prisma.models.<Model>.where`) — the broadest: wherever this model appears anywhere in the lens's projection, apply this condition. Placement-independent; this is the mechanism `omitSensitiveFieldsFromLens` rides.

`projectLens` merges all three before consumption: each visit's `whereClauses` is the union of node-declared wheres and mapDefaults wheres for that visit's model, keyed by path.

### How pagination applies them

- **Root clauses**: compiled in `applyFilterLensWheresToPrismaWhere` and ANDed into the query unconditionally — superadmin included. Lens narrowing is authorization shape, not a visibility preference.
- **Non-root clauses**: `applyFilterLensWheresToPrismaWhere` compiles each once, keyed by dotted path, then walks the fully composed where (caller base where + advanced search + simple search). Wherever the query traverses a relation, the clause folds in with operator-aware semantics: ANDed inside `some`/`none`/`is` and bare to-one nesting; into `every` by implication (an out-of-scope row must never fail it); as a fail-closed `is` sibling on bare `isNot`. A relation the query never touches contributes nothing — the lens where doesn't add joins, it colors the joins the query already makes.
- **Soft-delete scope** is not paginate's job: the db client's soft-delete extension scopes the final query, its include/select trees and the lens count plans. It is visibility, not authorization, and the endpoint decides it — superadmin endpoints (the admin router) run unscoped; every other route is scoped to not-deleted rows for every caller, superadmin included.

One line: **root where = who's in the list; relation where = what you see when you look sideways from a row; model where = the same, declared once per model instead of once per edge.**

## Controllers

Use `makeController()` with responders:

```typescript
import { db } from '@template/db';
import { makeController } from '#/lib/utils/makeController';

export const userReadController = makeController(userReadRoute, async (c, respond) => {
  const { id } = c.req.valid('param');

  const user = await db.user.findUnique({ where: { id } });
  if (!user) throw makeError({ status: 404, message: 'User not found' });

  return respond.ok(user);
});
```

`db` is always imported, never read from the request: it is one client for the whole process, and it finds the open transaction by itself.

### Respond Types

| Method | Status | Use Case |
|--------|--------|----------|
| `respond.ok(data)` | 200 | Read, Update |
| `respond.created(data)` | 201 | Create |
| `respond.noContent()` | 204 | Delete |

---

## Module Examples

Complete real-world examples showing all patterns together.

### AuthProvider Module

**Location:** `apps/api/src/modules/authProvider/`

A worked example of the route patterns: encryption, permissions, and public and private endpoints in one module. What the providers are and who may manage them is [AUTH.md § Multi-Provider Authentication](./AUTH.md#multi-provider-authentication-authprovider); this section shows only the code.

#### Module Structure

```
authProvider/
├── controllers/
│   ├── authProviderReadMany.ts          # GET /authProviders (public)
│   ├── authProviderUpdate.ts            # PATCH /authProviders/:id
│   ├── authProviderDelete.ts            # DELETE /authProviders/:id
│   └── adminAuthProviderReadMany.ts     # GET /admin/authProviders
├── routes/
│   └── [matching route files]
├── schemas/
│   └── authProviderSchemas.ts
├── tests/
│   └── authProvider.test.ts
└── index.ts                              # Router exports
```

#### Endpoints

| Method | Path | Permission | Description |
|--------|------|-----------|-------------|
| GET | `/authProviders` | Public | List platform providers (Google, GitHub) |
| GET | `/organizations/:id/authProviders` | Public | List platform + org providers |
| POST | `/organizations/:id/authProviders` | `own` | Create org auth provider |
| PATCH | `/authProviders/:id` | `own` | Update auth provider |
| DELETE | `/authProviders/:id` | `own` | Delete auth provider |
| GET | `/admin/authProviders` | Superadmin | List all providers (admin only) |

#### Example: Read Platform Providers (Public)

```typescript
// controllers/authProviderReadMany.ts
import { makeController } from '#/lib/utils/makeController';
import { configuredPlatformProviders } from '#/lib/auth/platformProviders';

export const authProviderReadManyController = makeController(
  authProviderReadManyRoute,
  async (_c, respond) => {
    const platformProviders = configuredPlatformProviders();
    return respond.ok(platformProviders);
  },
);
```

**No database query** - platform providers are static configuration loaded from env vars.

#### Example: Create Organization Provider (Encrypted)

```typescript
// organization/controllers/organizationCreateAuthProvider.ts
import { db, organizationId, userId } from '@template/db';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';

export const organizationCreateAuthProviderController = makeController(
  organizationCreateAuthProviderRoute,
  async (c, respond) => {
    const org = contextResource<'organization'>(c);
    const user = c.get('user')!;
    const { secrets, ...body } = c.req.valid('json');

    const data = {
      ...body,
      id: Bun.randomUUIDv7(),
      organizationId: organizationId(org.id),
      createdBy: userId(user.id),
    };

    // Encrypt secrets before storage
    const encryptedData = await encryptField('authProvider', 'secrets', { ...data, secrets });

    const provider = await db.authProvider.create({
      data: { ...data, ...encryptedData },
    });

    // Strip encrypted fields from response
    const { encryptedSecrets, encryptedSecretsMetadata, encryptedSecretsKeyVersion, ...safeProvider } = provider;

    return respond.created(safeProvider);
  },
);
```

**Key patterns:**
- Extract `secrets` from body before creating data object
- Use `encryptField()` helper (see ENCRYPTION.md)
- Strip encrypted fields from response using destructuring
- Return `201 Created` with sanitized provider

#### Example: Read Organization Providers (Permission-Aware)

```typescript
// organization/controllers/organizationReadAuthProvider.ts
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { configuredPlatformProviders } from '#/lib/auth/platformProviders';
import { check, schemaMap } from '@template/permissions/rebac';

export const organizationReadAuthProviderController = makeController(
  organizationReadAuthProviderRoute,
  async (c, respond) => {
    const organization = contextResource(c);
    const user = c.get('user');
    const permix = c.get('permix');

    // Owners see all providers (enabled + disabled), others see only enabled
    const isOwner = user && check(permix, 'organization', organization, 'own');

    const platformProviders = configuredPlatformProviders();

    const orgProviders = await db.authProvider.findMany({
      where: {
        organizationId: organization.id,
        ...(isOwner ? {} : { enabled: true }),
      },
      omit: {
        encryptedSecrets: true,
        encryptedSecretsMetadata: true,
        encryptedSecretsKeyVersion: true,
      },
    });

    return respond.ok({
      platform: platformProviders,
      organization: orgProviders,
    });
  },
);
```

**Key patterns:**
- Combine platform + org providers in single response
- Permission-based filtering (owners see all, others see enabled only)
- Use Prisma `omit` to exclude encrypted fields
- Return structured response `{ platform: [], organization: [] }`

#### Request/Response Examples

**Create SAML provider:**
```bash
POST /organizations/org_123/authProviders
Content-Type: application/json

{
  "provider": "SAML",
  "name": "Company SSO",
  "enabled": true,
  "secrets": {
    "entityId": "https://company.com/saml",
    "ssoUrl": "https://company.com/sso",
    "certificate": "-----BEGIN CERTIFICATE-----\n..."
  }
}

# Response (201 Created):
{
  "data": {
    "id": "ap_xyz",
    "organizationId": "org_123",
    "provider": "SAML",
    "name": "Company SSO",
    "enabled": true,
    "createdBy": "usr_456",
    "createdAt": "2026-02-12T10:00:00Z"
    // Note: secrets fields omitted from response
  }
}
```

**Read org providers:**
```bash
GET /organizations/org_123/authProviders

# Response (200 OK):
{
  "data": {
    "platform": [
      { "provider": "GOOGLE", "name": "Google", "enabled": true },
      { "provider": "GITHUB", "name": "GitHub", "enabled": true }
    ],
    "organization": [
      { "id": "ap_xyz", "provider": "SAML", "name": "Company SSO", "enabled": true }
    ]
  }
}
```

#### Integration with Frontend

`useAuthProviders` (`packages/ui/src/hooks/useAuthProviders.ts`) reads these routes; see [FRONTEND/AUTH.md](FRONTEND/AUTH.md#useauthproviders).

---

## Response Format

All responses are wrapped in `{ data }`:

```typescript
// Single item
{ "data": { "id": "...", "name": "..." } }

// List
{ "data": [{ "id": "..." }, { "id": "..." }] }
```

### Pagination

For paginated endpoints (`paginate: true`), pass metadata as second arg:

```typescript
return respond.ok(data, { pagination });
```

Response includes pagination metadata:

```typescript
{
  "data": [...],
  "pagination": {
    "page": 1,
    "pageSize": 10,
    "total": 100,
    "totalPages": 10
  }
}
```

Query params: `?page=1&pageSize=10` (defaults: page=1, pageSize=10, max=10000)

Other metadata (totals, aggregates, etc.) can be added the same way via the second argument to `respond.ok()`.

### paginate() Utility

Use `paginate()` for list endpoints. It automatically handles search, filters, orderBy, and pagination from context.

**Canonical pattern**:
```typescript
import { paginate } from '#/lib/paginate';

// Simple - just context and delegate
const { data, pagination } = await paginate(c, db.user);

// With filters
const { data, pagination } = await paginate(c, db.user, {
  where: { isActive: true },
});

// With includes/omits
const { data, pagination } = await paginate(c, db.token, {
  where: { spaceId: space.id },
  omit: { keyHash: true },
});

return respond.ok(data, { pagination });
```

If you need relation data, pass `include` in the options first. In many cases that is enough. For more complex relation payloads, an explicit `paginate<Delegate, Item>` item type is still acceptable.

`paginate()` expects a route-typed controller context from `makeController()`, so validated query params stay typed all the way through the helper.

**What paginate() handles automatically:**
- Reads `page`, `pageSize` from query params
- Reads `search`, `searchFields` from bracket notation (parsed post-auth via `searchFieldsFromContext`)
- Reads `filterLens` from route context (set by middleware) — used for picks-based whitelist + server-side where
- Reads `orderBy` from query and parses it (`buildOrderBy`: `callerOrderBy` > `clientOrderBy` > `defaultOrderBy` > `{ id: 'desc' }`)
- Calls `searchToPrismaWhere` for the simple search (`search`) and the advanced search (`searchFields`)

**Stable pagination and defaults**: `paginate()` automatically appends `{ id: desc }` as a tiebreaker if no `id` ordering is specified. Because every model ID is UUIDv7 (time-sortable), `{ id: desc }` already provides newest-first chronological ordering on the primary key index — do **not** pass `defaultOrderBy: { createdAt: 'desc' }`. Pass `defaultOrderBy` only when a list needs a non-chronological default (e.g., `{ name: 'asc' }` or `[{ slug: 'asc' }, { updatedAt: 'desc' }]`), and pass `orderBy` only to pin a sort order ahead of client sorting. For long or changing sets, use `cursorPaginate` (`apps/api/src/lib/paginate/cursorPaginate.ts`) with `paginate: 'cursor'`.

### Search & Filtering

> **Critical distinction — `filterLens` controls FILTER SHAPE, not response shape.**
> `filterLens.root.picks` is the list of fields the consumer can pass in `searchFields[...]`. It does NOT determine what fields the API returns — that's `responseSchema`. The two are independent. A field can be in the response but not searchable, or vice versa.

List endpoints support search via query parameters. Define a `filterLens` on the route and search schemas are auto-injected for the SDK / OpenAPI surface.

**Simple search** — every word looked for across the text fields the lens shows, by kind: String → `contains`, String[] → `has` (Postgres only), Json → `string_contains`. A lens with no text to search matches no row.
```
GET /api/v1/organizations?search=acme
```

The lens is the only place that says what a list can search, and simple search reads what a person sees: it skips every `id`, and skips a value whose `sources` entry has a `label`, because the label is a field of its own. Showing a family by name is what makes `?search=google` find its integrations. A source with no label (`sources: { type: true }`) is searched by its value.

Simple search looks at the row and at the to-one relations in the lens. It skips to-many relations, because each one becomes a `some` subquery with a leading-wildcard `contains` that runs once per row: on a table of about 130,000 rows that took over 30 seconds a search. `searchFields` still reaches them, and still takes an `id`, as `orderBy` does.

Every related name in the lens is joined again for each word, and Postgres spends time choosing the order of the joins even on a small table: with 14 related names on the inquiry lists, a three-word search took over 2 seconds to plan, and with 6 it took 0.15. Where a lens has many relations, let people search the few they would type and only pick the rest: `{ ...labelledId(), picks: ['id'] }` keeps the label for the picker and leaves it out of both `search` and `searchFields`.

**Advanced search** — bracket notation per field:
```
GET /api/v1/organizations?searchFields[name]=acme&searchFields[slug]=corp
```

**Bracket operators** — nested brackets:
```
# Text operators
GET /api/v1/users?searchFields[email][contains]=@example.com
GET /api/v1/users?searchFields[name][startsWith]=John

# Comparison
GET /api/v1/products?searchFields[price][gte]=100&searchFields[price][lte]=500

# Relation filters
GET /api/v1/users?searchFields[posts][some][status]=published
GET /api/v1/orgs?searchFields[members][every][role]=admin
GET /api/v1/items?searchFields[comments][none][flagged]=true
```

**Clause groups via `AND` / `OR`** — every path sharing a prefix merges into one object, so a relation carries one group by default. Two filters on the SAME relation therefore need a combinator with numbered groups, or the second silently merges into the first and changes its meaning:
```
# One group: ONE post must be both published AND pinned
GET /api/v1/users?searchFields[posts][some][status]=published&searchFields[posts][some][pinned][:]=true

# Two groups: one published post AND a (possibly different) pinned post
GET /api/v1/users?searchFields[AND][0][posts][some][status]=published&searchFields[AND][1][posts][some][pinned][:]=true

# Same two groups under OR: either will do
GET /api/v1/users?searchFields[OR][0][posts][some][status]=published&searchFields[OR][1][posts][some][pinned][:]=true

# Nested: verified, and either published or pinned
GET /api/v1/users?searchFields[AND][0][verified][:]=true&searchFields[AND][1][OR][0][posts][some][status]=published&searchFields[AND][1][OR][1][posts][some][pinned][:]=true
```
Indices are required — repeated keys merge, so siblings need them to stay distinct. A combinator names no field, so it does not lengthen the field path a group's leaves resolve against, and only searchable fields are allowed inside each group. It does count as a level against the max-10 nesting guard. Capped at 25 groups each: every group can carry its own relation subqueries.

The two combinators differ in one place. `AND` is associative with the enclosing `AND`, so its groups flatten into it. `OR` is not, so it stays one condition whose arms are each group's own leaves AND'd together. Nest them freely on the wire; the typed `searchFields` schema advertises only one level, because each advertised level multiplies the inlined shape across every read route's OpenAPI doc.

**Supported operators:** `contains`, `startsWith`, `endsWith`, `equals`, `not`, `gt`, `gte`, `lt`, `lte`, `in`, `notIn`, `has`, `hasSome`, `hasEvery`, `isEmpty` (list fields), `some`, `every`, `none`, `is`, `isNot`, plus the `AND` / `OR` combinators above.

**`fuzzy` forgives typos.** It works on every searchable String column that has a trigram index (DATABASE.md, *Trigram Search Indexes*), and matches when a word in the value is close to the term. `search=` is not affected.
```
GET /api/v1/users?searchFields[name][fuzzy]=Hamiltn   finds Alexander Hamilton
```
How close counts is Postgres's default (a `pg_trgm` word similarity of 0.6). It finds a longer word with one letter missing, and usually misses swapped letters and short names: "Micheal" does not find Michael.
A term has 1 to 50 characters, and a request holds at most one of these filters, because each scores every row the index does not rule out. Anything else is a 400, as is `fuzzy` on a column with no trigram index. A NULL is never close to a term, so it counts as no match under `every`, `none` and `isNot` too, where `contains` leaves it unknown.

**Bare values default to the field's operator** — `searchFields[email]=foo` is shorthand for the field's default op (String → `contains`, scalar/enum lists → `has`, others → `equals`). The leaf schema accepts either the bare value or the operator object.

**JSON fields** filter (not order) via their own operators: `path` (dotted string or array), `string_contains`, `string_starts_with`, `string_ends_with`, `equals`, `not`. The `path` shape is provider-specific (Postgres key array / MySQL JSONPath) — handled by `dialect` (`packages/db/src/lens/dialect.ts`, imported from `@template/db/lens`).
```
GET /api/v1/events?searchFields[meta][path]=user.id&searchFields[meta][string_contains]=abc
```

**`null` / `true` / `false` via the `[:]` symbol marker** — query strings are all strings, so to pass an actual JS `null`/boolean (e.g. an is-null check) use the `[:]` segment. Only those three tokens are allowlisted (no eval).
```
GET /api/v1/orgs?searchFields[deletedAt][equals][:]=null   # is-null
GET /api/v1/users?searchFields[emailVerified][:]=true
```

**Same-model field references via the `[@]` marker** — compares two fields on the same model using Prisma's native `prisma.<model>.fields.<field>` (and `{ not: { equals: fields.<field> } }` for `not`, following Prisma's SQL 3-valued NULL semantics). Supported on `equals`, `not`, `lt`, `lte`, `gt`, `gte` (explicit operator required; no `mode: 'insensitive'`, `in`/`notIn`, pattern operators, lists, or `Json`). Works inside nested relation hops (the referenced field is relative to the hop's model); a dotted path crosses to another model and returns 400.
```
GET /api/v1/contacts?searchFields[updatedAt][gt][@]=createdAt
GET /api/v1/users?searchFields[tokens][some][expiresAt][gt][@]=createdAt
```

**Typed SDK surface:** the `searchFields` schema is generated from the route's `filterLens` — shared `<Type>[Nullable|List]Filter` components (`StringFilter`/`StringNullableFilter`/`StringListFilter`/`IntFilter`/`FloatFilter`/`DateTimeFilter`/`BooleanFilter`, etc.) plus `JsonFilter` and `FieldReference`, with operators and nullability sourced from the server's own `fieldFilterCapability` so the schema and runtime stay in lockstep. Enum fields inline their lens-narrowed value set. The FE reads this back via `fieldsFromOpenApiOperation` (no `x-*` vendor extensions).

### Route declaration (lens narrowing)

The `filterLens` field on `readRoute` is a `LensNarrowing` from `@inixiative/json-rules` (3.0+). Shape:

```typescript
import { lensFor } from '@template/db/lens';

readRoute({
  model: Modules.organization,
  many: true,
  paginate: true,
  responseSchema: OrganizationSchema,
  filterLens: {
    parent: lensFor('Organization'),         // anchors the lens
    root: {
      picks: ['name', 'slug', 'description'],  // filterable columns (columns only — never a relation)
      // omits: [...],                       // alternatively: exclude specific fields
      // enumOmits: { Status: ['draft'] },   // hide enum values from the SDK type surface
      // where: { ... },                     // server-enforced row filter (Condition AST)
      // relations: { author: { picks: [...], where: ... } },  // turns a relation on, and scopes it
    },
  },
});
```

**Relations** are off until the route's `filterLens` turns them on, through `relations` (never `picks`):
```typescript
root: {
  picks: ['name', 'slug'],
  relations: { organizationUsers: { picks: ['role'], relations: { user: { picks: ['name'] } } } },
}
```

**A related row is filtered by its `id` and named by its label, never by the foreign key.** Only a superadmin can filter a list by a foreign key, and nobody can search or sort by one: `omitSensitiveFieldsAndForeignKeys` hides them from all three and from the SDK's `searchFields` types. The response still carries them.

The relation costs a join and is worth it. It leaves out a related row that was deleted, where the foreign key still matches it, and it gives the picker names to show. Turn the relation on and declare how a person picks the row: `labelledId()` labels it by `name`, and `labelledId('email')` by another column:
```typescript
import { lensFor, labelledId } from '@template/db/lens';

filterLens: {
  parent: lensFor('Integration'),
  root: { relations: { integrationFamily: labelledId() } },  // { picks: ['id', 'name'], sources: { id: { label: 'name' } } }
}
// GET /api/v1/me/integrations?searchFields[integrationFamily][id][equals]=…
```

`validateRouteFilterLens` refuses to boot a route whose lens picks a foreign key, or shows a related row's `id` with no `sources` entry. A model with no `name` passes its label column, `labelledId('email')`; one that nothing names declares `sources: { id: true }`.

Everything the lens shows can be guessed through the filter, a letter at a time, by whoever may read the list. Show a related column only where that reader may know it.

**Server-enforced filtering — `root.where`:**

Filters go in `root.where`. A per-request value is a `bind` token in it (see below). The where goes through `toPrisma` and AND-merges into the final Prisma where.

```typescript
filterLens: {
  parent: lensFor('Inquiry'),
  root: {
    picks: ['type', 'status'],
    enumOmits: { InquiryStatus: ['draft', 'canceled'] },  // SDK type surface
    where: {
      all: [
        { field: 'targetModel', operator: 'equals', value: 'Organization' },
        { field: 'status', operator: 'notIn', value: ['draft', 'canceled'] },  // server enforcement
      ],
    },
  },
},
```

**Defense in depth — `enumOmits` + `where`:** `enumOmits` hides values from the SDK type surface (consumer types can't even express the omitted enum value). `where` enforces the same filter server-side. **Both are needed**: type narrowing prevents accidental misuse, server `where` enforces under raw API calls. `paginate()` reads `searchFields` from the raw bracket query, not the schema-validated query, so `searchToPrismaWhere` re-checks enum values against the lens: an omitted or unknown value is a 400, never an empty 200 or a Prisma 500.

### Per-request scope — bind tokens

A lens is static: nothing narrows it per request. A ctx-aware condition (tenant scope, user ownership) is a `bind` token in the route's static `filterLens`, and the controller supplies its value to `paginate`, which refuses a lens whose required tokens are missing:

```typescript
const inquiryReceivedNarrowing: LensNarrowing = {
  parent: lensFor('Inquiry'),
  root: {
    picks: ['type', 'status'],
    where: { field: 'targetOrganizationId', operator: 'equals', bind: 'organizationId' },
  },
};

const { data, pagination } = await paginate(c, db.inquiry, {
  bindings: { organizationId: contextResource<'organization'>(c).id },
});
```

### Admin routes

Admin routes typically don't restrict picks — superadmin's `allowAnyField` bypasses the whitelist at runtime. But `paginate()` still needs a narrowing on context to enter `searchToPrismaWhere`. Declare a bare lens:

```typescript
readRoute({
  model: Modules.organization,
  many: true,
  paginate: true,
  admin: true,
  filterLens: { parent: lensFor('Organization') },  // bare lens, no narrowing applied
  responseSchema,
});
```

No `picks` / `omits` / `where` — the lens just anchors the model so `paginate()` knows what kind it's filtering. With `allowAnyField: true` (superadmin), a request may filter any field in the schema, foreign keys included; one that does not exist is a 400.

### Controller — `paginate()` integration

```typescript
export const organizationReadManyController = makeController(route, async (c, respond) => {
  const { data, pagination } = await paginate(c, db.organization);
  return respond.ok(data, { pagination });
});
```

With additional ad-hoc filters (raw Prisma escape hatch — not type-safe against the lens):
```typescript
const { deleted } = c.req.valid('query');
const { data, pagination } = await paginate(c, db.organization, {
  where: { deletedAt: deleted === 'true' ? { not: null } : null },  // AND-merged with narrowing
});
```

### How it works

1. `prepareMiddleware` injects an inline middleware that sets `filterLens` on context from the route's static `filterLens`
2. After auth runs, `paginate()` binds the narrowing's tokens from its `bindings`, reads `searchFields` on demand via `searchFieldsFromContext(c)` (`#/lib/context/searchFieldsFromContext`), and calls `searchToPrismaWhere`
3. `searchToPrismaWhere` looks each field up in the lens (whether the lens shows it, its type, its allowed enum values) and checks operators, nullability and coercion via `fieldFilterCapability`. `applyFilterLensWheresToPrismaWhere` then adds the lens's own wheres

### Security

- Only paths the lens shows can be searched: columns kept by `picks` / `omits`, through relations the route's `filterLens` turns on
- **Superadmin bypass:** users with `platformRole: 'superadmin'` may filter any field in the schema (`allowAnyField: true`), not only the lens's.
- A field the lens hides and a field that does not exist get the same 400
- Relations must be turned on by the route's `filterLens` (non-superadmin)
- Max 10 levels of nesting in the bracket query
- A route that paginates must declare a `filterLens`; `paginate` throws a 500 without one
- `root.where` is AND-merged into the prisma where — server enforces even when the SDK type would allow a value through

### Bracket Notation Query Parsing

The API parses bracket notation in query strings into nested objects on demand post-auth (so unauthenticated requests return 401 before query syntax validation runs, and malformed `searchFields` keys, markers, or forbidden segments return 400 instead of silently widening results).

**Single level**: `?filters[status]=active&filters[tier]=premium`
```typescript
{ filters: { status: 'active', tier: 'premium' } }
```

**Multiple levels (operators)**: `?searchFields[price][gte]=100&searchFields[price][lte]=500`
```typescript
{ searchFields: { price: { gte: 100, lte: 500 } } }
```

**Deep nesting (relation filters)**: `?searchFields[posts][some][status]=published`
```typescript
{ searchFields: { posts: { some: { status: 'published' } } } }
```

**How it works:**
1. Controllers and `paginate()` read `searchFields` post-auth via `searchFieldsFromContext(c)` (`#/lib/context/searchFieldsFromContext`)
2. `searchFieldsFromContext` calls `parseBracketNotation(c.req.url, 'searchFields')`, scoped to `searchFields` params so unrelated query params never break a route
3. Malformed bracket keys, invalid `[:]` / `[$]` marker values, raw `$field` or prototype segments, conflicting paths, and non-record roots fail closed with HTTP 400
4. Downstream utilities like `searchToPrismaWhere` validate operators, nullability, types, and `[@]` field references against the route's `filterLens` and `fieldFilterCapability`

**Implementation:** `apps/api/src/lib/utils/parseBracketNotation.ts` and `apps/api/src/lib/context/searchFieldsFromContext.ts`.

**Use cases:**
- `searchFields[name]=value` for an advanced search
- `filters[status]=active` for complex filtering (future)
- Any custom bracket notation your API needs

**Note**: This is a generic utility - it parses ALL bracket notation, not just search-related params. Specific handling (like search validation) happens in downstream utilities like `searchToPrismaWhere`.

### Relation Field Security

A relation is off until the route's `filterLens` (the first narrowing over `lensFor(...)`) turns it on through `relations`. `picks` names columns only; a relation name in `picks` is a `wrong_kind` error. Each relation object keeps its own columns and may turn on further relations:

```typescript
filterLens: {
  parent: lensFor('Organization'),
  root: {
    picks: ['name', 'slug'],
    relations: {
      organizationUsers: {
        picks: ['role'],
        where: { field: 'role', operator: 'notEquals', value: 'pending' },  // descent scope
        relations: {
          user: { picks: ['name'] },
        },
      },
    },
  },
}

// Allowed queries:
?searchFields[organizationUsers][some][role]=admin              // ✓ organizationUsers is on, role kept
?searchFields[organizationUsers][some][user][name]=John         // ✓ organizationUsers.user is on, name kept

// Rejected queries (non-superadmin):
?searchFields[organizationUsers][some][secretField]=hack        // ✗ not kept on organizationUsers
?searchFields[organizationUsers][some][user][email]=test        // ✗ not kept on organizationUsers.user
?searchFields[spaces][some][name]=x                             // ✗ spaces is not turned on

// Superadmin: all valid fields allowed regardless of the lens (allowAnyField bypass)
```

A narrowing layered on another can only narrow: it may hide a relation (`omits`) or restate one its parent turned on to add a `where`, and its wheres may read only what the parent shows. Turn on everything a route crosses in its `filterLens`.

**Validation:**
- The full path must be shown by the lens (non-superadmin users)
- Superadmin (`platformRole: 'superadmin'`) bypasses the whitelist entirely
- Relation operators (`some`, `every`, `none`) automatically supported
- Error thrown for non-whitelisted fields (not silently ignored)

### OrderBy

List endpoints support dynamic sorting via query parameters.

**Format**: `?orderBy[]=field:direction`

**Examples**:
```
GET /api/v1/users?orderBy[]=name:asc
GET /api/v1/users?orderBy[]=createdAt:desc&orderBy[]=name:asc
GET /api/v1/users?orderBy[]=organization.name:asc  // Nested fields supported
```

**Lens-constrained (default):** when a route declares a `filterLens`, `orderBy` is **auto-injected** as an enum of `<field>:asc|desc` over the lens's orderable paths (`orderablePaths` — excludes to-many crossings + Json/Bytes; in cursor mode `paginate: 'cursor'`, `isCursorOrderableField` further restricts to required root `gt`/`lt`-comparable scalars derived from `@inixiative/json-rules`). When a lens exposes no orderable paths, `orderBy` is omitted from the route schema. You don't add it manually; the SDK/OpenAPI surface only offers sortable fields, and an unlisted field is a 400.

**Cursor pagination (`cursorPaginate`):** `buildCursorOrderBy` (`apps/api/src/lib/paginate/buildCursorOrderBy.ts`) applies the same `callerOrderBy > clientOrderBy > defaultOrderBy` precedence, anchors the chain with the model's `@id`, always rejects sensitive fields (even for superadmin, so values cannot leak into `nextCursor`), and rejects fields excluded by `select`/`omit`.

**Shared wire format:** `@template/shared/orderBy` (`ORDER_BY_ITEM_PATTERN`, `parseOrderByString`, `parseOrderByStrings`, `formatOrderByItem`, `formatOrderByItems`) is shared by the API schema, query builders, URL persistence, and UI hooks, enforcing camelCase / Prisma `_meta` path segments and rejecting `snake_case`.

**Manual fallback (no lens):** routes without a `filterLens` can take the generic schema:
```typescript
import { orderByRequestSchema } from '#/lib/routeTemplates/orderBySchema';

readRoute({
  model: Modules.user,
  many: true,
  query: z.object({
    orderBy: orderByRequestSchema,
  }),
  responseSchema,
});
```

**In controller**:
```typescript
const { deleted } = c.req.valid('query');

const { data, pagination } = await paginate(c, db.organization, {
  where: {
    deletedAt: deleted === 'true' ? { not: null } : deleted === 'false' ? null : undefined,
  },
});
```

**Path notation** - Supports nested fields up to 5 levels deep:
- `name:asc` - Direct field
- `user.email:desc` - Nested relation
- `organization.user.email:asc` - Deep nested

**Security:** Uses `ORDER_BY_ITEM_PATTERN` (`@template/shared/orderBy`) + lens enum whitelisting to prevent injection attacks.

---

## Frontend Metadata

Filter surface metadata (picks, enum subsets, server-side scope) is encoded in the route's `filterLens` and flows into the OpenAPI spec via the per-route `searchFields` query schema. The SDK and the frontend `fieldsFromOpenApiOperationId` read it from there.

> **Filter shape vs response shape (recap):** narrowing controls what consumers can **filter** on. The response payload shape comes from `responseSchema`, totally separate. A field can be in the response but not searchable, or searchable but stripped from the response.

### OpenAPI surface (Phase 4 work-in-progress)

Routes with a `filterLens` automatically expose a typed `searchFields` query parameter in the OpenAPI spec. SDK consumers get autocomplete on field names and (where declared) enum-narrowed values:

```typescript
// Route declaration
readRoute({
  model: Modules.me,
  submodel: Modules.inquiry,
  action: 'sent',
  many: true,
  paginate: true,
  responseSchema: inquiryResponseSchema,
  filterLens: {
    parent: lensFor('Inquiry'),
    root: { picks: ['type', 'status'] },
  },
});

// SDK-generated typed call:
// client.meReadManyInquiriesSent({ searchFields: { type: { equals: 'intro' } } })
```

### Extracting Metadata

Use `fieldsFromOpenApiOperation(path, method)` or `fieldsFromOpenApiOperationId(operationId)` to read the list fields from the OpenAPI spec:

```typescript
import { fieldsFromOpenApiOperationId } from '@template/ui/lib/fieldsFromOpenApi';

const meta = fieldsFromOpenApiOperationId('meReadManyOrganizations');
// meta.searchableFields, meta.orderableFields, meta.enumFilters
```

### Data Config + Filters

`queryCapabilitiesFromOpenApi(operationId, options?)` builds a `ListQueryCapabilities` from the operation's metadata
(`searchableFields`, `orderableFields`, `enumFilters`, `defaultOrderBy`, `canSearch`, `canOrder`);
`useListSearchFilterAndOrderState(config)` drives the live filter/search/order state. See [FRONTEND/API_CLIENT.md](FRONTEND/API_CLIENT.md#data-hooks) for the full
wiring (debounce, URL/history state, `buildFilterQuery`).

```typescript
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib';
import { useListSearchFilterAndOrderState } from '@template/ui/hooks';

const config = queryCapabilitiesFromOpenApi('meReadManyOrganizations', {
  defaultOrderBy: [{ field: 'createdAt', direction: 'desc' }],
});
const { search, setSearch, orderBy, toggleOrderBy, query } = useListSearchFilterAndOrderState(config);
```

**Benefits:**
- Single source of truth — searchable/orderable fields + enum values come from the OpenAPI spec (generated from the `filterLens`), no hand-maintained field lists
- Frontend stays in sync with the API automatically; `usePaginatedData(queries.list)` derives `capabilities` (`searchableFields`, `orderableFields`, `enumFilters`) directly from `queryKey[0]._id` via `queryCapabilitiesFromOpenApi`, and `<ListFilters list={list} sourceValues={queries.sourceValues} filters={[...]} />` (`packages/ui/src/components/primitives/ListFilters.tsx`) wires search, static SDK enum selects, and optional `sourceValues` selects with no DB enum imports or per-page filter state
- For DB-backed dropdown options (sourced relations declared on `filterLens`), add a normal `readRoute({ ..., action: 'readSourceValues', responseSchema: sourceValuesResponseSchema })` (`apps/api/src/lib/routeTemplates/lensResponseSchema.ts`) whose controller calls `fetchLensSourceValues(c, lens, { bindings })` (`apps/api/src/lib/prisma/fetchLensSourceValues.ts`, intersecting every sourced model with `fetchAdmittedRecordsWhere`). It returns `SourceValues[]` (the same `sourceValuesSchema` reused by authoring `lensResponseSchema`), consumed via `<ListFilters>` / `sourceFilterSelectOptions` (`packages/ui/src/lib/listFilterOptions.ts`). Keep `readLens` (`lensResponseSchema`: `{ source, sourceValues, decoration }`) as a separate pattern for authoring lenses (`segment`, `emailTemplate`) whose lens shape is needed by builders/editors.

---

## Error Responses

All routes return standardized error responses: throw `makeError` for caller errors, and let the error handler normalize everything else. The few responses outside the envelope (better-auth's `/api/auth/*`, the telemetry beacon, a failed WebSocket upgrade) are listed in [ERRORS.md](ERRORS.md#the-global-handler).

**Contract:**

```typescript
{
  "error": "RESOURCE_NOT_FOUND",    // Stable machine label
  "message": "User not found",      // User-safe message
  "guidance": "fixInput",           // Behavior hint for UI
  "fieldErrors": {                  // Optional (validation only)
    "email": ["Already taken"]
  },
  "requestId": "abc-123"            // Always present (support/tracing)
}
```

**Supported HTTP codes and default guidance:**

| Code | Label | Default Guidance |
|------|-------|------------------|
| 400 | BAD_REQUEST | fixInput |
| 401 | AUTHENTICATION_FAILED | reauthenticate |
| 403 | PERMISSION_DENIED | requestPermission |
| 404 | RESOURCE_NOT_FOUND | fixInput |
| 405 | METHOD_NOT_ALLOWED | contactSupport |
| 409 | CONFLICT | fixInput |
| 410 | RESOURCE_GONE | fixInput |
| 413 | PAYLOAD_TOO_LARGE | fixInput |
| 415 | UNSUPPORTED_MEDIA_TYPE | contactSupport |
| 422 | VALIDATION_ERROR | fixInput |
| 429 | RATE_LIMITED | tryAgain |
| 500 | SERVER_ERROR | contactSupport |
| 502 | BAD_GATEWAY | tryAgain |
| 503 | SERVICE_UNAVAILABLE | refreshAndRetry |
| 504 | GATEWAY_TIMEOUT | tryAgain |

**Usage:**

```typescript
import { makeError } from '#/lib/errors';

// Throw with explicit status and message
throw makeError({
  status: 404,
  message: 'Organization not found',
});

// Status defaults to 500, message defaults to HTTP status name
throw makeError({});

// Override default guidance
throw makeError({
  status: 404,
  guidance: 'tryAgain',
});

// Include field errors for validation
throw makeError({
  status: 422,
  message: 'Invalid input',
  fieldErrors: { email: ['Must be a valid email'] },
});
```

> `makeError` options are `{ status?, message?, guidance?, fieldErrors? }` only —
> do **not** pass `requestId`. The error handler stamps `requestId` onto the
> thrown `AppError` from request context, so every error response carries it.

**How it works:**

- `makeError` returns an `AppError` (an `HTTPException`) with a pre-built JSON body
- The error handler stamps `requestId` and returns that body; a plain `HTTPException` (from Hono middleware or a library) is wrapped in the same envelope with its status, message and headers
- Unknown errors are normalized to 500 with standardized body
- Request validation failures (body, query, path, headers) are **422** with `fieldErrors`: the root app's `validationDefaultHook` rethrows the `ZodError`, and the handler formats it. There is no `{"success":false,"error":{"name":"ZodError"}}` shape. Set `defaultHook` only on a root app (`app.ts`, `createTestApp`); every router mounted under it inherits it (`@hono/zod-openapi` ≥ 1.6)
- Prisma errors (P2002, P2025) map to 409/404 with standardized body

Types are defined in `@template/shared/errors` and derived from `HTTP_ERROR_MAP` to prevent drift.

Default guidance for unknown/internal errors: `contactSupport`.

`type` is optional and not required by default. In most cases, `status + guidance` is enough to drive frontend behavior.

Never throw `new HTTPException` in API code; throw `makeError` (the `no-raw-http-exception` CI rule enforces it).

---

## Complex Operations & HTTP Status

### Batch Operations

For operations that execute multiple sub-requests (like batch APIs), use consistent HTTP status semantics.

**Pattern:** Always return `200 OK` with detailed status in payload

**Rationale:**
- Complex multi-request operations have mixed outcomes
- Single HTTP status code cannot represent partial success/failure
- Clients must inspect detailed results anyway
- Clear separation: HTTP status (operation succeeded) vs payload status (outcome)

**Example - Batch API:**
```typescript
// Always returns 200 with detailed results
{
  data: {
    batch: [[...]], // Detailed request results
    summary: {
      status: 'success' | 'partialSuccess' | 'failed',
      successfulRequests: 5,
      failedRequests: 2,
      ...
    }
  }
}
```

**When to use 200 for operations:**
- Batch/bulk operations
- Multi-step workflows
- Operations with partial success scenarios
- Any operation where detailed inspection is required

**When to use 4xx/5xx:**
- Request validation failure (400, 422)
- Authentication/authorization failure (401, 403)
- Single-resource operations that fail (404, 500)
- Security violations (400)

See [BATCH.md](./BATCH.md) for comprehensive batch API documentation.

---

## Authorization

Every route declares how it is authorized in its own config (enforced at compile time by `RouteAuthorization` on the five route builders), and the route template installs the check in `prepareMiddleware`:

```typescript
// An action on the loaded record
readRoute({
  model: 'organizationUser',
  permission: 'read',
  responseSchema,
});

// A create or a list under an owner: the action on a pseudo record of the submodel under the owner
createRoute({
  model: 'organization',
  submodel: 'contact',
  submodelPermission: 'create',
  bodySchema,
  responseSchema,
});

// The /me router loads actingUser(c) as the owner
readRoute({
  model: 'me',
  submodel: 'integration',
  many: true,
  skipId: true,
  submodelPermission: 'read',
  responseSchema,
});

// Answers without a credential, on purpose
readRoute({
  model: 'organization',
  public: true,
  responseSchema,
});

// A top-level create: authenticates in middleware, authorizes the pseudo record built from the validated input in makeController
createRoute({
  model: 'organization',
  permission: 'create',
  bodySchema,
  responseSchema,
});

// Authorizes in its own controller or service, backed by a typed entry in modules/selfAuthorizedRoutes/
createRoute({
  model: 'project',
  submodel: 'projectIntegration',
  selfAuthorized: 'projectCreateProjectIntegration',
  bodySchema,
  responseSchema,
});
```

| Declaration | Who passes |
|---|---|
| `permission` | whoever holds the action on the loaded record (`validatePermission`), or on the pseudo record(s) built from the validated input in `makeController` for top-level `permission: 'create'` |
| `submodelPermission` | whoever holds the action on a pseudo record of the submodel under the loaded owner (`validateSubmodelPermission`), or for `submodelPermission: 'create'` on the submodel's pseudo record in `makeController`: the validated input, with the loaded owner's fields written over it |
| `authenticated: true` | any authenticated user JWT or API token (`validateAuthenticatedMiddleware`) |
| `public: true` | anyone, with or without a credential |
| `selfAuthorized` | authorized inside the controller/service; must name a registered key in `modules/selfAuthorizedRoutes/` matching the route's `operationId` |
| `admin: true` (mounted on the admin router) | a superadmin (`validateSuperadmin` installed by both `adminRouter` and `routeAuthorizationMiddleware`) |
| `internal: true` (mounted on the internal router) | the internal shared secret (`validateInternalSecret` installed by both `internalRouter` and `routeAuthorizationMiddleware`) |

Every route declares exactly one of these, and `permission` / `submodelPermission` take an action's name: a rule with conditions is named in the permission schema, never written on the route. Omitting a declaration, combining two, passing `undefined` / `public: false` / `authenticated: false`, passing `submodelPermission` without `submodel`, or passing a `selfAuthorized` key that does not match the route's `operationId`, or misdeclaring `requireRecentTwoFactor` (not `true`, combined with `public`/`internal`/`forbid.jwt`, or missing `forbid: { tokens: true }`) throws when the route is built (`validateRoute` → `validateRouteAuthorization` + `validateDeferredCreateRoute` + `validateRouteTwoFactor`). A route never lists `validatePermission`, `validateSubmodelPermission`, or `validateAuthenticatedMiddleware` manually (`scripts/ci/rules/no-manual-permission-middleware.sh` enforces this across `apps/api/src`), and every module controller file must export a `makeController(matchingRoute, handler)` call (enforced statically across `apps/api/src/modules/**/controllers/*.ts` by `scripts/ci/rules/controllers-use-make-controller.sh` and at boot for auto-registered modules by `autoRegisterRoutes` via `CONTROLLER_ROUTE`).

Why: a check a route can forget is a check nothing can count. Each declaration is published in the OpenAPI spec (`x-permission`, `x-submodel-permission`, `x-authenticated`, `x-public`, `x-self-authorized: <category>`, beside `x-forbid-*` and `x-require-recent-two-factor`), and `apps/api/src/routes/openapiSecurity.test.ts` reads the spec of the mounted app: every non-admin/non-internal operation must carry exactly one authorization extension, `/api/admin` and `/api/internal` operations must carry none, and every key in `modules/selfAuthorizedRoutes/` must match a mounted operation (stale entries fail too). The public and the authenticated-only operations are listed in that test by name, so making a route public fails it until the list names the route.

Self-authorized routes are split into one file per category under `modules/selfAuthorizedRoutes/` (ordered by module within each file, with category injected by `registry.ts`): `filteredList`, `bodyScoped`, and `transition`.

## Rate Limits and Middleware

Route middleware executes in a fixed order in `prepareMiddleware`:

1. `meResourceMiddleware` (for `model: Modules.me`) — rejects unauthenticated callers (`401`) and binds `c.resource`
2. `routeArgsSetter` — attaches the `ResolvedRouteArgs` block to context (`c.get('routeArgs')`)
3. `forbid` — credential-kind gates (`tokens`, `jwt`, `spoof`, `batch`), so refused tokens/spoofs cannot exhaust a person's per-user rate-limit buckets
4. `rateLimits` — ordered route-specific limiters (`authRateLimit`, `credentialChangeRateLimit`, `twoFactorRateLimit`), run ahead of DB loads, permission checks, and recent 2FA checks
5. `includeDeleted` → `resourceContextMiddleware` → `filterLens` — loads the target record
6. `routeAuthorizationMiddleware` — runs `validateSuperadmin` / `validateInternalSecret` / `validateAuthenticatedMiddleware` / `validatePermission` / `validateSubmodelPermission` (deferred create routes run `validateAuthenticatedMiddleware` here and `validateDeferredCreatePermission` in `makeController` after validation)
7. `routeTwoFactorMiddleware` (`requireRecentTwoFactor: true`) — runs `assertRecentTwoFactor` when declared (`validateRouteTwoFactor` enforces `forbid: { tokens: true }` at boot), and emits `x-require-recent-two-factor: true` in OpenAPI (on deferred creates, this runs before `makeController`'s post-validation create check)
8. `middleware` — route-specific post-authorization middleware (refused at boot on deferred create routes by `validateDeferredCreateRoute`)

```typescript
actionRoute({
  model: 'me',
  action: 'twoFactor/totp/start',
  skipId: true,
  forbid: { tokens: true, spoof: true, batch: true },
  permission: UserAction.manageTwoFactor,
  rateLimits: [credentialChangeRateLimit, twoFactorRateLimit],
  requireRecentTwoFactor: true,
});
```

See [AUTH.md](AUTH.md#validation-middleware) for all available validation middlewares.

---

## Schemas

### Default: Use ScalarSchema

```typescript
import { UserScalarSchema } from '@template/db/zod/models';
```

### Inputs from Generated

```typescript
import { UserScalarInputSchema } from '@template/db';
```

### Colocation Rule

- **Colocate in route file** by default
- **Separate file** only when shared across multiple routes

```typescript
// In route file (default)
const bodySchema = z.object({ name: z.string() });
export const userCreateRoute = createRoute({ model: 'user', bodySchema, ... });

// Shared → validations/userBody.ts
export const userBodySchema = z.object({ ... });
```

### Cross-Field Validations

Route build throws on a `bodySchema` that carries an object-level `.refine()`/`.superRefine()`: sanitizing rebuilds its shape and would drop them silently. Pass cross-field checks as `bodyRefinement`, `queryRefinement` or `paramsRefinement`: optional `superRefine` callbacks on the route args, annotated with the value's type. `makeController` runs each on the validated value before the handler; a failure throws its `ZodError` into the same 422 `VALIDATION_ERROR` envelope as a schema failure. With `many`, the body refinement runs per item. An omitted optional body skips it. None of them reach the OpenAPI document or SDK.

```typescript
createRoute({
  model: Modules.organization,
  submodel: Modules.organizationUser,
  bodySchema,
  bodyRefinement: (body: z.infer<typeof bodySchema>, ctx) => {
    if (!body.userId && !body.email)
      ctx.addIssue({ code: 'custom', message: 'Either userId or email is required' });
  },
  responseSchema,
});
```

Field-level refinements (inside the shape) stay on the schema.

A body that names a false-polymorphic target uses `polymorphicBodyRefinement` as its `bodyRefinement`; see [HOOKS.md#request-validation](HOOKS.md#request-validation).

---

## Router Exports

Export both normal and admin routers with `Router` suffix:

```typescript
export const userRouter = new OpenAPIHono<AppEnv>();
export const adminUserRouter = new OpenAPIHono<AppEnv>();
```

Mount in module index:

```typescript
// index.ts
userRouter.openapi(userReadRoute, userReadController);
adminUserRouter.openapi(adminUserReadManyRoute, adminUserReadManyController);

export { userRouter, adminUserRouter };
```

### Info routes

A body field stored in a Prisma `Json` column (inquiry `content`, contact `value`, segment `conditions`) reaches the OpenAPI spec as a generic JSON value, because its shape depends on another field. Request bodies stay plain (no discriminated unions); validation stays where it is. A public `GET /api/v1/<module>/info` route lists every type and its shape instead, generated from the registry that validates it, never hand-listed:

| Route | Generated from | Lists |
|-------|---------------|-------|
| `/webhookSubscription/info` | `webhookOwnerAllowedModels` | `models` per owner, `signature` key |
| `/inquiry/info` | `inquiryServices` | per type: `sources`, `targets`, `content` / `resolutionInput` / `resolution` JSON Schema, `unique`, `defaultExpirationDays` |
| `/contact/info` | `ContactRegistry` | per type: `input` and stored `value` JSON Schema, `subtype` rule, `uniqueness`, label and icon |
| `/segment/info` | `segmentRuleLens` | every readable field with its kind; `conditions` is tagged `rule` and points at json-rules |

Every info route answers `{ guide, types }`. `types` is what the table lists; `guide` maps each dotted path under it (`types.*.input`, `types.fields[].path`) to what that key means. The guide is generated: each key is described once with `.describe()` on the response schema, built with `infoResponseSchema(types)`, and `descriptionsBySchemaFieldPath(responseSchema)` (`apps/api/src/lib/jsonSchema/descriptionsBySchemaFieldPath.ts`) reads those descriptions back through `z.toJSONSchema`. `descriptionsBySchemaFieldPath.test.ts` fails on any key left undescribed.

An info route is a `readRoute({ action: 'info', skipId: true, public: true })` mounted by hand ahead of `autoRegisterRoutes` (see `apps/api/src/modules/inquiry/index.ts`). Because it declares `public: true`, it answers without a session. Zod schemas become JSON Schema through `toJsonSchema` (`apps/api/src/lib/jsonSchema/toJsonSchema.ts`, zod 4 `z.toJSONSchema`): `input` for what a caller sends, `output` for what is stored. The body field points at its route with `z.unknown().describe('… see GET /api/v1/<module>/info')`; `transformJsonFields` keeps that description on the JSON value it substitutes.

`sanitizeRequestSchema` also runs `normalizeStringFields` (`apps/api/src/lib/routeTemplates/utils/normalizeStringFields.ts`) over every request body: plain string fields trim leading and trailing whitespace before validation, and nullable plain string fields coerce empty/whitespace-only strings to `null` (preserving OpenAPI 3.1 emission verbatim). Sensitive fields (`SENSITIVE_FIELD_NAMES`), password write fields (`currentPassword`, `newPassword`), and raw `mjml` markup are skipped automatically.

Expiring write bodies use `expiryInputSchema` (`apps/api/src/lib/routeTemplates/expiryInputSchema.ts`) for `expiresAt`: callers may pass an ISO 8601 timestamp (including past dates when editing other fields on an expired record), `{ relativeMs }` (positive integer milliseconds anchored to server `Date.now()`), or `null` (never expires). Omitting `expiresAt` on `PATCH` leaves the stored deadline unchanged. Responses always return the concrete `expiresAt` timestamp (or `null`).

---

## File Organization

### Core (always present)

```
modules/<resource>/
├── controllers/     # One file per endpoint
├── routes/          # One file per endpoint
└── index.ts         # Router registration
```

### Common Folders (as needed)

| Folder | Purpose |
|--------|---------|
| `constants/` | Static values, config |
| `services/` | Complex business logic |
| `schemas/` | Shared Zod schemas (when not colocated) |
| `transformers/` | Data transformation functions |
| `validations/` | Validation helpers that need the DB or context |
| `utils/` | Module-specific utilities |
| `handlers/` | Job handlers (in jobs module) |
| `tests/` | Test files |

### Also

- External services: adapter modules in `apps/api/src/lib/` (`storage/`, `errorReporter/`) and `packages/email/src/client/`, each one interface over swappable providers (see [ADAPTERS.md](ADAPTERS.md)); a single-provider SDK client goes in `apps/api/src/lib/clients/`
