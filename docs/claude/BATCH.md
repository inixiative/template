# Batch API

<!-- toc:start -->

## Contents

- [Overview](#overview)
- [Basic Usage](#basic-usage)
- [Execution Strategies](#execution-strategies)
  - [transactionAll](#transactionall)
  - [transactionPerRound](#transactionperround)
  - [allowFailures](#allowfailures)
  - [failOnRound](#failonround)
- [Request Interpolation](#request-interpolation)
  - [Syntax](#syntax)
  - [Examples](#examples)
  - [Security Validations](#security-validations)
  - [Escapes](#escapes)
  - [References in SDK-built paths](#references-in-sdk-built-paths)
- [Status Tracking](#status-tracking)
  - [Status Values](#status-values)
  - [Strategy-Specific Behavior](#strategy-specific-behavior)
  - [Reading Status](#reading-status)
  - [HTTP Status Code Semantics](#http-status-code-semantics)
- [Security](#security)
  - [Singleton Pattern](#singleton-pattern)
  - [Absolute URL Protection](#absolute-url-protection)
  - [Routes That Cannot Batch](#routes-that-cannot-batch)
  - [Limits](#limits)
  - [Timeout Calculation](#timeout-calculation)
- [Implementation Patterns](#implementation-patterns)
  - [Pattern: Type-Safe Constants](#pattern-type-safe-constants)
  - [Pattern: Strategy Implementation](#pattern-strategy-implementation)
  - [Pattern: Batch Context](#pattern-batch-context)
  - [Pattern: Locks and Transactions](#pattern-locks-and-transactions)
- [Testing](#testing)
- [Known Limitations](#known-limitations)
- [See Also](#see-also)

<!-- toc:end -->

Execute multiple API requests in a single HTTP call with transaction support, interpolation, and flexible failure handling.


---

## Overview

The Batch API allows clients to:
- Execute multiple requests in a single HTTP call
- Choose transaction vs non-transaction strategies
- Interpolate values from previous round results
- Handle failures gracefully or atomically

**Endpoint:** `POST /api/v1/batch/execute`

**Key Features:**
- 4 execution strategies with different failure semantics
- Request interpolation using `<<roundIndex.requestIndex.path>>` syntax
- Detailed status tracking (success/partialSuccess/failed)
- Security validations (no nested batches, absolute URLs blocked)
- Configurable timeouts based on request count

Frontend reads batch through `apiBatchQuery` and `usePrefetchBatchQueries`, each read keeping its own React Query cache entry: [API_CLIENT.md § Batched Queries](FRONTEND/API_CLIENT.md#batched-queries-apibatchquery-useprefetchbatchqueries).

---

## Basic Usage

```typescript
const response = await fetch('/api/v1/batch/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    strategy: 'allowFailures', // required
    requests: [               // array of rounds
      [                        // round 0: parallel requests
        { method: 'GET', path: '/api/v1/me' },
        { method: 'GET', path: '/api/v1/me/organizations' }
      ],
      [                        // round 1: runs after round 0
        { method: 'GET', path: '/api/v1/me/spaces' }
      ]
    ],
    headers: {                 // optional: shared headers for all requests
      'X-Custom-Header': 'value'
    }
  })
});

const { data } = await response.json();
console.log(data.summary.status); // 'success' | 'partialSuccess' | 'failed'
console.log(data.batch);           // Array of round results
```

A request's own `headers` replace the shared ones, whatever the case of either name. Every request is sent as JSON.

**Response Structure:**
```typescript
{
  data: {
    batch: [                    // Array of rounds
      [                         // Round 0 results
        { status: 200, body: { data: {...} } },
        { status: 200, body: { data: {...} } }
      ],
      [                         // Round 1 results
        { status: 200, body: { data: {...} } }
      ]
    ],
    summary: {
      totalRounds: 2,
      completedRounds: 2,
      totalRequests: 3,
      successfulRequests: 3,
      failedRequests: 0,
      strategy: 'allowFailures',
      status: 'success'         // Overall outcome
    }
  }
}
```

---

## Execution Strategies

Choose a strategy based on your transaction and failure handling needs.

### transactionAll

**Use when:** All operations must succeed or rollback together (atomic operation)

**Behavior:**
- Wraps all rounds in a single database transaction
- Any failure rolls back everything
- Best for: Creating related entities that must coexist

**Status outcomes:**
- `success` - All requests succeeded
- `failed` - Any request failed (all changes rolled back)

```typescript
// Example: Create organization + first user atomically
{
  strategy: 'transactionAll',
  requests: [
    [{ method: 'POST', path: '/api/v1/organization', body: {...} }],
    [{ method: 'POST', path: '/api/v1/organization/<<0.0.body.data.id>>/users', body: {...} }]
  ]
}
```

### transactionPerRound

**Use when:** Each round should be atomic, but previous rounds can stay committed

**Behavior:**
- Each round runs in its own transaction
- Round N+1 can use data from committed round N
- Earlier rounds stay committed even if later rounds fail
- Best for: Multi-step workflows where partial progress is acceptable

**Status outcomes:**
- `success` - All rounds succeeded
- `failed` - First round failed (no progress made)
- `partialSuccess` - Some rounds succeeded before failure

```typescript
// Example: Create resources in stages
{
  strategy: 'transactionPerRound',
  requests: [
    [{ method: 'POST', path: '/api/v1/organization', body: {...} }],  // Committed
    [{ method: 'POST', path: '/api/v1/space', body: {...} }],          // Committed
    [{ method: 'GET', path: '/api/v1/invalid' }]                       // Fails, but above stay
  ]
}
```

### allowFailures

**Use when:** You want to attempt all requests regardless of failures

**Behavior:**
- Continues executing all rounds even if requests fail
- No transactions - each request commits independently
- Completes all rounds before returning
- Best for: Bulk operations where some failures are expected

**Status outcomes:**
- `success` - All requests succeeded
- `failed` - All requests failed (100% failure rate)
- `partialSuccess` - Some succeeded, some failed

```typescript
// Example: Bulk delete (some might already be deleted)
{
  strategy: 'allowFailures',
  requests: [
    [
      { method: 'DELETE', path: '/api/v1/resource/id1' },
      { method: 'DELETE', path: '/api/v1/resource/id2' },
      { method: 'DELETE', path: '/api/v1/resource/id3' }
    ]
  ]
}
```

### failOnRound

**Use when:** Stop on first failure but return partial results

**Behavior:**
- Executes rounds sequentially
- Stops after first round containing failures
- Completes all requests in the failing round before stopping
- No transactions - requests commit as they succeed
- Best for: Sequential operations where later steps depend on earlier success

**Status outcomes:**
- `success` - All requests succeeded
- `failed` - All requests failed (100% failure rate)
- `partialSuccess` - Some succeeded before stopping

```typescript
// Example: Setup workflow that should stop on failure
{
  strategy: 'failOnRound',
  requests: [
    [{ method: 'POST', path: '/api/v1/organization', body: {...} }],  // Runs
    [{ method: 'GET', path: '/api/v1/invalid' }],                     // Fails, stops here
    [{ method: 'POST', path: '/api/v1/space', body: {...} }]          // Never runs
  ]
}
```

---

## Request Interpolation

Reference values from previous round results using `<<roundIndex.requestIndex.path>>` syntax.

### Syntax

```
<<roundIndex.requestIndex.fieldPath>>
```

- `roundIndex`: Which round (0-based)
- `requestIndex`: Which request within that round (0-based)
- `fieldPath`: Dot-notation path into that request's result (`{ status, body }`), so `body.data.id` reads the response body (`apps/api/src/modules/batch/services/interpolation.ts`)

### Examples

```typescript
{
  requests: [
    // Round 0: Create organization
    [
      {
        method: 'POST',
        path: '/api/v1/organization',
        body: { name: 'Acme Corp', slug: 'acme' }
      }
    ],
    // Round 1: Use organization ID from round 0
    [
      {
        method: 'POST',
        path: '/api/v1/organization/<<0.0.body.data.id>>/users',
        body: { email: 'user@acme.com' }
      }
    ]
  ]
}
```

**Interpolation in:**
- `path` - Most common use case
- `body` fields - Can interpolate into request body values
- `headers` - Can interpolate into header values

### Security Validations

Interpolation syntax is validated to prevent:
- Nested interpolation: `<<0.0.body.data.<<1.0.id>>>>` ❌
- Current/future round references: `<<1.0.id>>` from round 1 ❌
- Malformed syntax: `<<invalid>>` ❌
- An unescaped stray `<<` or `>>` (text like `a << b`) ❌: escape it
- Bracketed text that is not a reference (`<<x>y>>`, `<<invalid>>`) ❌: escape it. Extra leading `<` before a reference are text (`<<<0.0.id>>` → `<` plus the value).

### Escapes

Every string the batch interpolates (path, body values, headers) reads a backslash run directly before `<<` or `>>` as escapes: each `\\` is one literal backslash, and an odd backslash makes the bracket literal. Backslashes anywhere else are left as they are.

| String value | Arrives as |
|---|---|
| `a \<< b \>> c` | `a << b >> c` |
| `x \\<<0.0.body.data.id>>` | `x \` followed by the resolved id |
| `C:\\dir\file` | unchanged |

Each bracket is escaped on its own: `\<<0.0.id>>` leaves the `>>` unescaped and errors, so escape whole strings with `escapeBatchInterpolation` rather than by hand. A client that sends text it does not mean as references escapes it with `escapeBatchInterpolation` (`@template/shared/batchInterpolation`); the server parses with `tokenizeBatchInterpolation` from the same module, so the two never disagree.

### References in SDK-built paths

The SDK percent-encodes path and query values, so a reference written into a path param arrives as `%3C%3C0.0.body.data.id%3E%3E`. Before interpolating a path, the server decodes exactly that shape, with any encoded backslashes (`%5C`) directly before its brackets (`decodePercentEncodedBatchReferences`), and no other encoding, so `%2F`, `%20` and the rest keep their meaning. Only that shape is decoded, so every other bracket in a URL stays percent-encoded and reaches the route as written; escaping it would leave a stray backslash. A client putting user text into a batched path escapes only the reference-shaped runs, with `escapeBatchReferencesInUrlValue` (`@template/shared/batchInterpolation`): `encodeURIComponent(escapeBatchReferencesInUrlValue(text))` arrives as exactly `text`, while an unescaped value shaped like a reference resolves. `batchQuery` (`@template/sdk`) does this for every path and query value it builds. After decoding, an escaped bracket run is literal text again; the server percent-encodes it back (with any backslashes directly before it) when it writes the path, so the URL parser never reads that backslash as `/`.

A resolved value is encoded where it lands in the path or query (`encodeURIComponent`), so one reference fills exactly one segment or one query value: an id of `a/b`, `x?y=1` or `y#z` cannot move the request to another route or add a parameter. A value of exactly `.` or `..` is refused, since encoding leaves dots alone and the URL parser would treat it as a dot segment. Headers and the body take the value raw. After interpolation each request runs through `assertBatchable` again (`interpolateBatchableRequest`): the first check reads the path before any reference resolves, and the URL parser also reads `\` as `/` and drops tabs and newlines, so literal text around a reference could otherwise still climb into an unbatchable route. Why: a reference may point at any field of an earlier response, including text another user wrote.

---

## Status Tracking

Every batch response includes a `summary.status` field indicating overall outcome.

### Status Values

| Status | Meaning |
|--------|---------|
| `success` | All requests succeeded (100% success rate) |
| `partialSuccess` | Some succeeded, some failed (mixed results) |
| `failed` | All requests failed OR no progress made (100% failure or 0% completion) |

### Strategy-Specific Behavior

| Strategy | Success | Partial Success | Failed |
|----------|---------|-----------------|--------|
| **transactionAll** | All succeeded | ❌ Not possible | Any failed (all rolled back) |
| **transactionPerRound** | All rounds succeeded | Some rounds succeeded | First round failed (no progress) |
| **allowFailures** | All succeeded | Some succeeded | All failed |
| **failOnRound** | All succeeded | Some succeeded before stopping | All failed |

### Reading Status

```typescript
const { data } = await response.json();

// Always 200 HTTP status - check payload status
if (data.summary.status === 'success') {
  // All operations succeeded
} else if (data.summary.status === 'partialSuccess') {
  // Some succeeded - check individual results
  console.log(`${data.summary.successfulRequests}/${data.summary.totalRequests} succeeded`);
} else {
  // All failed or no progress made
  console.error('Batch operation failed');
}

// Inspect individual request results
data.batch.forEach((round, roundIndex) => {
  round.forEach((result, reqIndex) => {
    if (result.error) {
      console.error(`Round ${roundIndex}, Request ${reqIndex} failed:`, result.error);
    }
  });
});
```

### HTTP Status Code Semantics

**Key principle:** Batch operations always return `200 OK` with detailed results in payload.

**Rationale:**
- Batch operations are complex multi-request operations
- Single HTTP status code cannot represent mixed outcomes
- Clients must inspect detailed results anyway
- Clear separation: HTTP status (batch succeeded) vs payload status (request outcomes)

**Exception:** Only returns non-200 for:
- `400` - Invalid batch request syntax (validation failure)
- `400` - Nested batch request attempt (security violation)
- `400` - A request reaches a route marked `forbid: { batch: true }` (`x-forbid-batch: true` in OpenAPI)
- `500` - Unexpected server error (not request failures)

---

## Security

### Singleton Pattern

Batch requests cannot be nested:

```typescript
// ❌ This will return 400
fetch('/api/v1/batch/execute', {
  body: JSON.stringify({
    requests: [
      [{ method: 'POST', path: '/api/v1/batch/execute', ... }] // Rejected
    ]
  })
});
```

Detection: Requests with `X-Batch-Id` header are rejected.

### Absolute URL Protection

```typescript
// ❌ This will fail with 500 error in result
{
  requests: [
    [{ method: 'GET', path: 'https://evil.com/api' }] // Blocked
  ]
}
```

Only relative paths are allowed.

### Routes That Cannot Batch

A route whose effect a batch transaction cannot roll back (a signed JWT, a password, a 2FA mutation, a customer written at the billing provider) declares `forbid: { batch: true }` in its route args; `toOpenApi` emits `'x-forbid-batch': true` as an OpenAPI operation extension and `makeForbidMiddleware` also rejects batch sub-requests at runtime. `assertBatchable` (`apps/api/src/modules/batch/services/assertBatchable.ts`) scans every request of every round against the app's OpenAPI registry before anything runs, and one match refuses the whole batch with a 400. An interpolated segment (`<<0.0.body.id>>`) is resolved only when its round runs, so it counts as matching any route below it. Today: `POST /api/v1/batch/execute`, `POST /api/v1/me/changePassword`, `POST /api/v1/me/rotateJwts`, `POST /api/v1/me/redact`, all `POST /api/v1/me/twoFactor/*` mutations, `POST /api/admin/user/{id}/resetTwoFactor`, `PATCH /api/v1/billingAccount/{id}`, `POST /api/v1/billingAccount/{id}/createSetupSession`, and every Better Auth endpoint (`/api/auth/*`, any method), which signs, revokes and resets credentials outside the registry.

### Limits

```typescript
{
  requests: [
    // Max 10 rounds
    Array(11).fill([...]) // ❌ Rejected with 400
  ]
}

{
  requests: [
    [
      // Max 50 requests per round
      Array(51).fill({ method: 'GET', path: '...' }) // ❌ Rejected with 400
    ]
  ]
}

// Max 100 total requests across all rounds
```

### Timeout Calculation

```typescript
const timeout = 10000 + (totalRequests * 2000); // Base 10s + 2s per request
```

Transaction strategies apply timeout to entire batch. Non-transaction strategies may exceed timeout if individual requests are slow.

---

## Implementation Patterns

### Pattern: Type-Safe Constants

The executor declares `batchExecutionStrategies` and derives `BatchExecutionStrategy` from its keys in `apps/api/src/modules/batch/services/executor.ts`. The API uses the same keys to build the route schema.

**File:** `apps/api/src/modules/batch/constants.ts`

```typescript
export type { BatchExecutionStrategy } from '#/modules/batch/services/executor';
import { batchExecutionStrategies } from '#/modules/batch/services/executor';

export const batchExecutionStrategyEnum = Object.keys(batchExecutionStrategies) as [
  keyof typeof batchExecutionStrategies,
  ...Array<keyof typeof batchExecutionStrategies>,
];

// Use in route schema
z.enum(batchExecutionStrategyEnum)
```

**Benefits:**
- Add new strategy in one place
- Types automatically update
- Schema validation stays in sync
- Impossible to desync manually

### Pattern: Strategy Implementation

Each strategy implements `StrategyExecutor` interface:

```typescript
type StrategyExecutor = (
  app: Hono<AppEnv>,
  rounds: BatchRequest[][],
  sharedHeaders: Record<string, string>,
  baseRequest: Request,
  baseContext: Context<AppEnv>,
  timeout: number,
) => Promise<BatchResult>;
```

**Common structure:**
1. Initialize batch registry with `registerBatch(batchId, baseContext)`
2. Execute rounds (transaction or non-transaction)
3. Track success/failure counts
4. Calculate status based on strategy semantics
5. Cleanup with `unregisterBatch(batchId)`

### Pattern: Batch Context

Internal requests inherit authentication from parent request:

```typescript
// Parent request authenticated → all batch requests use same auth
const batchId = Bun.randomUUIDv7();
registerBatch(batchId, parentContext);

// Internal requests detect batch via X-Batch-Id header
const internalRequest = new Request(url, {
  headers: { 'X-Batch-Id': batchId }
});

// Middleware loads batch context and skips re-authentication
```

**State isolation:**

Each batch sub-request gets **deep clones** of mutable context to prevent state leakage:

```typescript
// apps/api/src/middleware/prepareRequestMiddleware.ts
if (batchContext) {
  // Read-only metadata (safe to share)
  c.set('app', batchContext.baseContext.get('app'));

  // Deep clone mutable state (isolated per request)
  const keysToClone = ['user', 'organizationUsers', 'organizations',
                       'spaceUsers', 'spaces', 'token', 'spoofedBy'];
  for (const key of keysToClone) {
    const value = batchContext.baseContext.get(key);
    c.set(key, value ? structuredClone(value) : null);
  }
}
```

**Why deep cloning matters:**
- Prevents mutations in one batch request from affecting subsequent requests
- Each request has its own isolated copy of user data, memberships, etc.
- Array/object mutations during request processing don't leak
- Fresh `permix` instance created per request (already isolated)

### Pattern: Locks and Transactions

Under `transactionAll` every sub-request writes into the batch's one transaction, and under
`transactionPerRound` into its round's. A lock a sub-request takes inside that transaction
(`withOwnerLock`, upserting `findForUpdate`) is held until the transaction settles — the batch's
commit or rollback, or the round's — never released when the sub-request returns, because its writes
are not yet visible to anyone else. Taking the same lock again later in the batch, or from parallel
sub-requests of one round, joins the batch's hold instead of waiting on itself; a `withOwnerLock`
holder also runs after the holders before it, and one whose turn comes after the transaction
settled throws instead of running. A lock wait past its `waitMs` fails that sub-request, which rolls the batch (or
round) back. See [DATABASE.md](./DATABASE.md#redis-locks-held-until-the-transaction-ends).

A round under `transactionAll` or `transactionPerRound` waits for every one of its sub-requests to
settle before a failure rolls the transaction back; a sub-request that throws (an absolute URL, a bad
interpolation) is recorded as a failed result rather than rejecting the round while its siblings
still run, which would let them finish outside the rolled-back transaction.

`allowFailures` and `failOnRound` run each round's sub-requests through `db.parallel` (capped by
`minimumConcurrencyLimitFor([ConcurrencyType.db])`), so each sub-request gets its own scope and its own
transaction; without that, parallel sub-requests sharing the parent request's scope joined whichever
transaction a sibling had open.

**Key files:**
- `apps/api/src/modules/batch/services/batchRegistry.ts` - In-memory storage
- `apps/api/src/middleware/prepareRequestMiddleware.ts` - Context injection + deep cloning
- `apps/api/src/middleware/auth/*.ts` - Auth skipping logic

---

## Testing

- `apps/api/src/modules/batch/tests/batchExecute.test.ts`: request execution, strategies, security validations and limits
- `apps/api/src/modules/batch/tests/batchOwnerLock.test.ts`: commit and rollback of the transaction strategies, under the owner lock
- `apps/api/src/modules/batch/tests/batchTokenReach.test.ts`: a token stays inside its credential in later rounds, and loses what a round took from it
- `apps/api/src/modules/batch/tests/batchTransactionCache.test.ts`: permission changes read inside one transaction, and none left behind by a rollback
- `apps/api/src/modules/batch/services/assertBatchable.test.ts`: routes a batch refuses, references in the path included
- `apps/api/src/modules/batch/services/interpolation.test.ts`: references to earlier rounds in paths, headers and bodies

**Run tests:**
```bash
cd apps/api
bun run test src/modules/batch/tests/batchExecute.test.ts
```

---

## Known Limitations

1. **In-memory batch registry** - Won't scale across multiple server instances. For distributed systems, migrate to Redis.

2. **No batch-level rollback for non-transaction strategies** - `allowFailures` and `failOnRound` commit requests as they succeed.

3. **Request order matters** - Interpolation requires sequential round execution. Can't parallelize rounds.

4. **Timeout applies globally** - Transaction strategies timeout entire batch, not individual requests.

---

## See Also

- [API_ROUTES.md](./API_ROUTES.md) - Route conventions
- [TESTING.md](./TESTING.md) - Test patterns
- [CONTEXT.md](./CONTEXT.md) - Request context system
