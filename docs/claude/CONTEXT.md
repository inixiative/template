# Context

<!-- toc:start -->

## Contents

- [Request Lifecycle](#request-lifecycle)
- [AppEnv Types](#appenv-types)
- [prepareRequestMiddleware](#preparerequestmiddleware)
  - [What It Does](#what-it-does)
- [Context Setters](#context-setters)
  - [setUserContext](#setusercontext)
  - [What It Does](#what-it-does)
  - [Direct Setters](#direct-setters)
- [Context Access](#context-access)
  - [Direct Access for Simple Values](#direct-access-for-simple-values)
    - [filterLens](#filterlens)
  - [Context Types](#context-types)
    - [TokenWithRelations](#tokenwithrelations)
  - [Complex Getters](#complex-getters)
    - [contextResource / contextResourceType](#contextresource--contextresourcetype)
    - [validatedBody / validatedQuery](#validatedbody--validatedquery)
    - [isSuperadmin](#issuperadmin)
- [Refreshing Context](#refreshing-context)
  - [refreshUserContext](#refreshusercontext)
- [Resource Context](#resource-context)
  - [resourceContextMiddleware](#resourcecontextmiddleware)
  - [Enforcement Rules](#enforcement-rules)
  - [Soft-Delete Invisibility](#soft-delete-invisibility)
  - [Lookup Parameter](#lookup-parameter)
  - [Custom Inclusions](#custom-inclusions)
- [Database Scope](#database-scope)
  - [Scope Methods](#scope-methods)
  - [Why Scoping Matters](#why-scoping-matters)
- [Job Context](#job-context)
  - [WorkerContext](#workercontext)
  - [Job Scope](#job-scope)
  - [Handler Usage](#handler-usage)
  - [Key Differences from Request Context](#key-differences-from-request-context)

<!-- toc:end -->


---

## Request Lifecycle

Middleware order defined in `apps/api/src/routes/api.ts`:

```
Request arrives
    ↓
corsMiddleware
  - Handles CORS headers and preflight
    ↓
prepareRequestMiddleware
  - Sets db, requestId, permix (fresh instance)
  - Initializes all context vars to null
  - Wraps request in db.scope(requestId)
    ↓
jwtAuthMiddleware (user JWT)
  - Verifies a JWT-shaped `Authorization: Bearer` (never `?token=`); cookies are ignored
  - Refuses a revoked JWT (401); keys or Redis unreachable → 503
  - Loads user + organizationUsers, calls setUserContext → sets up permix
    ↓
tokenAuthMiddleware (API token)
  - Skips if user already set (a JWT resolved the user)
  - Parses Authorization header or ?token=
  - Validates token hash, expiry, isActive
  - Sets token, optionally user
  - Calls setUserContext or sets up the token's org/space permissions
    ↓
spoofMiddleware (superadmin only)
  - Checks spoof-user-email header
  - Replaces user context with spoofed user
  - Sets spoofedBy to original admin
    ↓
resourceContextMiddleware (per-route)
  - Extracts :id param and model from path
  - Loads resource with custom inclusions
  - Enforces 404 (0 results) or 409 (>1 results)
  - Sets resource, resourceType
    ↓
The route's declared authorization check (validatePermission, validateSubmodelPermission, validateAuthenticatedMiddleware; deferred create routes authenticate here and run validateDeferredCreatePermission in makeController after validation)
    ↓
Route handler
  - Access context via getters
```

---

## AppEnv Types

Defined in `apps/api/src/types/appEnv.ts`:

```typescript
type AppVars = {
  app: OpenAPIHono<AppEnv>;
  db: Db;
  txn: Prisma.TransactionClient | undefined;
  user: User | null;
  organizationUsers: OrganizationUserWithEntitlements[] | null;
  organizations: Organization[] | null;
  spaceUsers: SpaceUserWithEntitlements[] | null;
  spaces: Space[] | null;
  token: TokenWithRelations | null;
  spoofedBy: User | null;
  authCredentialKind: 'jwt' | 'token' | null;
  jwtIsPlatformIssued: boolean;
  jwtTwoFactorVerified: boolean;
  jwtTwoFactorVerifiedAt: number | null;
  permix: Permix;
  requestId: string;
  resource: unknown;
  resourceType: AccessorName | null;
  routeArgs: ResolvedRouteArgs | null;
  filterLens: LensNarrowing | null;
};

type AppEnv = { Variables: AppVars };
```

| Variable | Type | Description |
|----------|------|-------------|
| `db` | `Db` | Prisma client for database access |
| `txn` | `TransactionClient \| undefined` | Active transaction client (if in txn) |
| `app` | `OpenAPIHono<AppEnv>` | App instance (for internal routing in batch API) |
| `user` | `User \| null` | Authenticated user (user JWT or token) |
| `organizationUsers` | `OrganizationUserWithEntitlements[] \| null` | User's org members |
| `organizations` | `Organization[] \| null` | All orgs user belongs to (flattened) |
| `spaceUsers` | `SpaceUserWithEntitlements[] \| null` | User's space members |
| `spaces` | `Space[] \| null` | All spaces user has access to (member + org owner) |
| `token` | `TokenWithRelations \| null` | API token with relations |
| `spoofedBy` | `User \| null` | Original admin when spoofing |
| `filterLens` | `LensNarrowing \| null` | Lens narrowing — controls FILTER surface (picks, enumOmits, server-enforced where). Set from the route's static narrowing. NOT response shape. |
| `permix` | `Permix` | Permission checker instance |
| `requestId` | `string` | UUID for request tracing |
| `resource` | `unknown` | Loaded resource from `:id` param |
| `resourceType` | `AccessorName \| null` | Model name of loaded resource |

---

## prepareRequestMiddleware

Located in `apps/api/src/middleware/prepareRequestMiddleware.ts`. Runs first on every request.

```typescript
export const prepareRequestMiddleware = async (c: Context<AppEnv>, next: Next) => {
  const batchId = c.req.header('x-batch-id');
  const batchContext = batchId ? batchContextById(batchId) : undefined;

  const requestId = batchContext?.baseContext.get('requestId') ?? Bun.randomUUIDv7();

  c.set('db', db);
  c.set('txn', batchContext ? db : undefined);
  c.set('requestId', requestId);
  c.set('permix', createPermissions());

  if (batchContext) {
    // App metadata is read-only, safe to reuse
    c.set('app', batchContext.baseContext.get('app'));

    // Deep clone mutable context to prevent mutation leakage between batch sub-requests
    const keysToClone = [
      'user',
      'organizationUsers',
      'organizations',
      'spaceUsers',
      'spaces',
      'token',
      'spoofedBy',
    ] as const;
    for (const key of keysToClone) {
      const value = batchContext.baseContext.get(key);
      c.set(key, value ? structuredClone(value) : null);
    }

    c.set('authCredentialKind', batchContext.baseContext.get('authCredentialKind'));
    c.set('jwtIsPlatformIssued', batchContext.baseContext.get('jwtIsPlatformIssued'));
    c.set('jwtTwoFactorVerified', batchContext.baseContext.get('jwtTwoFactorVerified'));
    c.set('jwtTwoFactorVerifiedAt', batchContext.baseContext.get('jwtTwoFactorVerifiedAt'));
    if (c.get('user') || c.get('token')) await installPermissionsFromRequestContext(c);
  } else {
    c.set('user', null);
    c.set('organizationUsers', null);
    c.set('organizations', null);
    c.set('spaceUsers', null);
    c.set('spaces', null);
    c.set('token', null);
    c.set('spoofedBy', null);
    c.set('authCredentialKind', null);
    c.set('jwtIsPlatformIssued', false);
    c.set('jwtTwoFactorVerified', false);
    c.set('jwtTwoFactorVerifiedAt', null);
  }

  c.set('resource', null);
  c.set('resourceType', null);
  c.set('filterLens', null);

  c.header('request-id', requestId);

  if (batchContext) {
    await next();
  } else {
    await withLogContext({ requestId }, () =>
      withLogScope('api', () => withLogScope(requestId, () => db.scope(requestId, next, 'api'))),
    );
  }
};
```

### What It Does

1. **Creates request ID** - UUID for correlating logs and responses
2. **Initializes permix** - Fresh permission instance (no permissions until auth runs)
3. **Nulls all auth vars** - Ensures clean slate for auth middleware (user, token, spoofedBy, organizationUsers, organizations, spaceUsers, spaces)
4. **Wraps in scopes** - Enables `db.currentScopeId()` and log correlation throughout request

---

## Context Setters

### setUserContext

Located in `apps/api/src/lib/context/setUserContext.ts`. Called by auth middleware after successful authentication.

```typescript
export const setUserContext = async (c: Context<AppEnv>, userWithRelations: UserWithRelations) => {
  const { organizationUsers, organizations, spaceUsers, spaces, ...user } = userWithRelations;

  c.set('user', user);
  c.set('organizationUsers', organizationUsers);
  c.set('organizations', organizations);
  c.set('spaceUsers', spaceUsers);
  c.set('spaces', spaces);

  await installPermissionsFromRequestContext(c);
};
```

`installPermissionsFromRequestContext` (`apps/api/src/lib/context/installPermissionsFromRequestContext.ts`) is the one place a request's table is built, for every credential: login, token sign-in, spoof, batch sub-requests and batch refresh. It replaces whatever the table held, sets the actor (`{ id: token.id, model: Token, ownerModel }` when a token is present, otherwise `{ id: user.id, model: User }`), sets the superadmin flag (from the request's user, or the user behind a User, OrganizationUser or SpaceUser token), and installs either the user's table or the token's permissions over its owner. Every token goes through `setTokenContext`, which never sets a user: a User token carries its user's members as context, any other token none.

### What It Does

1. **Splits user from org members** - Separates for individual access
2. **Sets user ID on permix** - Links permissions to the authenticated user
3. **Sets superadmin flag** - Bypasses all permission checks
4. **Sets up user permissions** - For user-owned resources
5. **Sets up org permissions** - For each org the user belongs to

### Direct Setters

For simple values, use `c.set()` directly:

```typescript
c.set('token', token);           // tokenAuthMiddleware
c.set('spoofedBy', originalUser); // spoofMiddleware
c.set('resource', loadedRecord);  // resourceContextMiddleware
c.set('resourceType', 'organization'); // resourceContextMiddleware
```

---

## Context Access

### Direct Access for Simple Values

Most context values can be accessed directly via `c.get()`:

```typescript
const user = c.get('user');                    // User | null
const token = c.get('token');                  // TokenWithRelations | null
const organizationUsers = c.get('organizationUsers');  // OrganizationUserWithEntitlements[] | null
const organizations = c.get('organizations');  // Organization[] | null
const spaceUsers = c.get('spaceUsers');        // SpaceUserWithEntitlements[] | null
const spaces = c.get('spaces');                // Space[] | null
const requestId = c.get('requestId');          // string
const db = c.get('db');                        // Db
const filterLens = c.get('filterLens');        // LensNarrowing | null
```

There are no getter helpers for these values: read them with `c.get()`, which is typed by the app's context variables.

#### filterLens

**Purpose:** Lens narrowing that drives the filter surface — `picks` (whitelisted searchable fields), `enumOmits` (hidden enum values), and `where` (server-enforced row scope). **Does NOT shape the response** — that's `responseSchema`.

**Set by:**
- `prepareMiddleware` (`apps/api/src/lib/routeTemplates/utils/prepareMiddleware.ts`) — its `filterLensSetter` reads the route's static `filterLens` and sets it on context
- Nothing narrows it per request. A per-request value (a tenant id, the caller) is a `bind` token in the static `filterLens`, supplied by the controller as `paginate(c, delegate, { bindings })`

**Example:**
```typescript
// Route declaration (static)
export const usersReadMany = readRoute({
  model: Modules.user,
  many: true,
  paginate: true,
  responseSchema,
  filterLens: {
    parent: lensFor('User'),
    root: {
      picks: ['name', 'email'],
      where: { field: 'organizationId', operator: 'equals', bind: 'organizationId' },
    },
  },
});

// Controller — supplies the lens's bind tokens; paginate() refuses a missing one
const { data, pagination } = await paginate(c, db.user, {
  bindings: { organizationId: contextResource<'organization'>(c).id },
});
```

**Used by:** `paginate()` → `searchToPrismaWhere()`, which lets a request filter only the fields the lens shows, then `applyFilterLensWheresToPrismaWhere()`, which adds the lens's own wheres. Superadmin's `allowAnyField` lifts the first, never the second.

### Context Types

Located in `apps/api/src/lib/context/types.ts`.

#### TokenWithRelations

Tokens include all possible relations for permission setup:

```typescript
type IntegrationWithRelations = WithTargetEntitlements<Integration> & {
  organizationUser?: OrganizationUserWithEntitlements | null;
  spaceUser?: SpaceUserWithEntitlements | null;
};

type TokenWithRelations = WithTargetEntitlements<Token> & {
  user: User | null;
  organization: Organization | null;
  organizationUser:
    | (OrganizationUserWithEntitlements & { organization: Organization; user: User })
    | null;
  space: Space | null;
  spaceUser:
    | (SpaceUserWithEntitlements & {
        organization: Organization;
        organizationUser: OrganizationUser;
        space: Space;
        user: User;
      })
    | null;
  integration: IntegrationWithRelations | null;
};
```

Every holder carries `targetEntitlements: Entitlement[]`, its not-deleted rows as stored (`includeTargetEntitlements(model)`, `packages/db/src/entitlements`, which names the holder's model because a member arm keys on the owner chain and an `OrganizationUser`'s relation also reaches its `SpaceUser` rows). `fetchTokenContext` reads the token with them, and `hydrate` loads the member and integration through `fetchCachedRecordWithTargetEntitlements`, which includes them for every holder. The rows become library entries only where a holder is handed to the permissions library (`entitlementEntriesOfHolder`, `@template/permissions`). The resource context loads the plain row; the read controllers include its rows.

Loaded by `tokenAuthMiddleware` based on token's `ownerModel`.

### Complex Getters

Some getters have logic and remain as functions in `apps/api/src/lib/context/`.

#### contextResource / contextResourceType

```typescript
import { contextResource, contextResourceType } from '#/lib/context/contextResource';

const org = contextResource<'organization'>(c);  // Typed based on generic
const modelName = contextResourceType(c);        // AccessorName | null
```

Accesses resources loaded by middleware for routes with `:id` parameter.

#### validatedBody / validatedQuery

```typescript
import { validatedBody, validatedQuery } from '#/lib/context/validatedRequestData';

const body = validatedBody<MyBodyType>(c);   // typed validated JSON body
const query = validatedQuery<MyQueryType>(c); // typed validated query params
```

Use in services and middleware that receive a generic `Context<AppEnv>` rather than the fully-typed route context from `makeController`. Avoids repeating the `(c.req as unknown as { valid: ... }).valid('json')` cast.

#### isSuperadmin

Two versions exist:

```typescript
// Context getter - extracts user from context, checks platformRole
import { isSuperadmin } from '#/lib/context/isSuperadmin';
if (isSuperadmin(c)) { /* ... */ }

// Permissions check - use when you have a User object directly
import { isSuperadmin } from '@template/permissions';
if (isSuperadmin(user)) { /* ... */ }
```

---

## Refreshing Context

### refreshUserContext

Located in `apps/api/src/lib/context/refreshUserContext.ts`. Reloads user's members and permissions mid-request.

```typescript
import { refreshUserContext } from '#/lib/context/refreshUserContext';

await refreshUserContext(c);
```

**What it does:**
1. With a token: re-runs the token sign-in (`fetchTokenContext` with the token's `keyHash`) and rebuilds through `setTokenContext`, so a member's token keeps exactly its own member row and a revoked token stops with a 401
2. With a user: reloads the user with all relations via `fetchUserWithRelations` (cached for 10 minutes) and rebuilds through `setUserContext`; a user who no longer exists stops with a 401
3. Either way the table is replaced, never added to

**When to use:**
- After adding/removing user from org or space
- After changing user's role in org or space
- When you need fresh member data mid-request
- In batch operations between rounds (data may have changed)

**Note:** Refreshes ALL permissions (user, org, space) to ensure consistency after member changes.

---

## Resource Context

### resourceContextMiddleware

Located in `apps/api/src/middleware/resources/resourceContextMiddleware.ts`. Automatically loads resources from `:id` params.

```typescript
// Extracts accessor from path: /api/v1/organization/:id → 'organization'
const accessor = pathParts[3] as AccessorName;

// Supports alternate lookups: ?lookup=slug
const lookup = c.req.query('lookup') || 'id';

// Finds resources via the db delegate for that accessor. The soft-delete
// extension scopes the lookup and its include tree — no filter here.
const resources = await db[accessor].findMany({
  where: { [lookup]: id },
  ...resourceContextArgs[accessor],  // Custom inclusions
});

// Enforces exactly one result
if (!resources.length) throw makeError({ status: 404, message: 'Resource not found' });
if (resources.length > 1) throw makeError({ status: 409, message: 'Multiple resources found' });

c.set('resource', resources[0]);
c.set('resourceType', accessor);
```

### Enforcement Rules

| Condition | Result |
|-----------|--------|
| `lookup` is `id` and param is not a UUIDv7 | 400 `id must be a uuidv7 (or pass `?lookup=<field>` to address by another column)` |
| `lookup` is not a non-list `String` scalar field, or is sensitive/internal | 400 `Invalid lookup field: <lookup>` |
| 0 results | 404 Resource not found |
| 1 result | Sets resource context |
| >1 results | 409 Multiple resources found |

### Soft-Delete Invisibility

The middleware adds no soft-delete filter of its own: the lookup runs through the db client, whose
soft-delete extension scopes it (see DATABASE.md → Soft-delete read scoping). **The endpoint
decides visibility, not the actor.** On every ordinary route a soft-deleted resource 404s for
everyone — a superadmin calling `/api/v1/organization/:id` included. Superadmin endpoints (mounted
on `adminRouter`, behind `validateSuperadmin`) run inside `db.withDeleted`, so there the lookup
resolves tombstones too. Revival is a create path, never load-the-deleted-row-by-id: an `upsert` on the plain unique inside
`db.withDeleted` finds the tombstone and `update: { deletedAt: null }` revives it, or `revive` on
the key followed by a create (DATABASE.md → Row Locks and Create-If-Missing). No caught unique
violation: the `no-unique-violation-catches` rule ratchets them down per file. Models without
`deletedAt` are unaffected.

### Lookup Parameter

By default, resources are looked up by `id` (which must be a UUIDv7, otherwise the request returns 400). Use `?lookup=` to query by other non-list `String` scalar fields that are neither sensitive nor internal:

```bash
# Default - lookup by id (UUIDv7)
GET /api/v1/organization/01960c5a-3b4d-7e8f-9a0b-1c2d3e4f5a6b

# Lookup by slug
GET /api/v1/organization/acme-corp?lookup=slug

# Lookup by email (for users)
GET /api/v1/user/user@example.com?lookup=email
```

The field must be unique or the request returns 409 if multiple matches found.

### Custom Inclusions

Define in `apps/api/src/middleware/resources/resourceContextArgs.ts`:

```typescript
export const resourceContextArgs: Partial<Record<AccessorName, object>> = {
  webhookSubscription: {
    include: {
      webhookEvents: { take: 10, orderBy: { createdAt: 'desc' } },
    },
  },
};

// Type the payload for contextResource<T>
export type ResourcePayloadMap = {
  webhookSubscription: Prisma.WebhookSubscriptionGetPayload<{
    include: { webhookEvents: { take: 10; orderBy: { createdAt: 'desc' } } };
  }>;
};
```

When you need related data on a resource, add it here rather than re-fetching in the controller.

---

## Database Scope

The database uses AsyncLocalStorage for request-scoped context.

### Scope Methods

```typescript
import { db } from '@template/db';

// Get current scope ID (request UUID or job ID)
const scopeId = db.currentScopeId();

// Get context type
const context = db.currentScopeContext();  // 'api' | 'worker' | undefined

// Check if inside a transaction
const inTxn = db.isInTxn();
```

### Why Scoping Matters

1. **Logging** - All logs within a scope share the same correlation ID
2. **Transactions** - Hooks can detect whether they're inside a transaction
3. **Debugging** - Trace any database call back to its originating request/job

---

## Job Context

Jobs have their own context, separate from HTTP request context.

### WorkerContext

```typescript
// apps/api/src/jobs/types.ts
type WorkerContext = {
  queue: JobsQueue;
  job: Job;
  signal?: AbortSignal;  // For superseding jobs
};
```

### Job Scope

```typescript
// worker.ts
await db.scope(`${job.name}:${job.id}`, async () => {
  const ctx: WorkerContext = { queue, job };
  await handler(ctx, job.data.payload);
});
```

### Handler Usage

```typescript
import { makeJob } from '#/jobs/makeJob';

export const myJob = makeJob<MyPayload>(async (ctx, payload) => {
  // db (imported from '@template/db') resolves to this job's scope; it is not on ctx
  // ctx.queue - for enqueueing follow-up jobs
  // ctx.job - BullMQ job instance (id, attemptsMade, etc.)
  // ctx.signal - abort signal (if using makeSupersedingJob)
  // log (imported from '@template/shared/logger') also writes to the job's log in Redis

  log.info('Starting processing');
  // ... job logic ...
  log.info('Completed');
});
```

### Key Differences from Request Context

| Aspect | Request Context | Job Context |
|--------|-----------------|-------------|
| Auth | User/token/permissions | None (system-level) |
| Scope ID | `{requestId}` | `{name}:{id}` |
| Context type | `'api'` | `'worker'` |
| Logging | Use `log` from `@template/shared` | The same `log`; the worker also copies each line to the job's log |
| Available in | Controllers/middleware | Job handlers |
