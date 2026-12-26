# Redis

<!-- toc:start -->

## Contents

- [Connection Management](#connection-management)
  - [Connection Strategy](#connection-strategy)
  - [Why Separate Connections?](#why-separate-connections)
- [Namespaces](#namespaces)
  - [Current Namespaces](#current-namespaces)
- [Built-In Uses](#built-in-uses)
  - [Cache (`cache:*`)](#cache-cache)
  - [Sessions (`session:*`)](#sessions-session)
  - [Rate Limiting (`limit:*`)](#rate-limiting-limit)
  - [Job Coordination (`job:*`, `lock:*`)](#job-coordination-job-lock)
  - [Supersede Lanes (`lane:*`)](#supersede-lanes-lane)
  - [WebSocket Pub/Sub (`ws:*`)](#websocket-pubsub-ws)
  - [BullMQ (`bull:*`)](#bullmq-bull)
- [Cache Utilities](#cache-utilities)
  - [cacheKey() Builder](#cachekey-builder)
  - [fetchThroughCache() Get-or-Set](#fetchthroughcache-get-or-set)
  - [fetchThroughCache() inside a transaction](#fetchthroughcache-inside-a-transaction)
  - [checkCache()](#checkcache)
  - [clearCacheKeysMatchingPattern()](#clearcachekeysmatchingpattern)
  - [Automatic Invalidation](#automatic-invalidation)
    - [Invalidation conventions](#invalidation-conventions)
  - [Rolling Caches](#rolling-caches)
- [Testing](#testing)
  - [In-Memory Mock](#in-memory-mock)
  - [Test Isolation](#test-isolation)
  - [Queue Mock](#queue-mock)
- [Error Handling](#error-handling)
  - [Connection Errors](#connection-errors)
  - [Cache Fallback](#cache-fallback)
  - [Key Validation](#key-validation)

<!-- toc:end -->


---

## Connection Management

Located in `packages/db/src/redis/`.

### Connection Strategy

| Connection | Purpose | Notes |
|------------|---------|-------|
| Main (`redisClient`) | All regular operations | Cache, rate limits, sign-in handshake sessions, OTP |
| Subscriber (`redisSubscriber`) | Pub/sub subscriptions | `SUBSCRIBE` is blocking, needs own connection |
| Publisher (`redisPublisher`) | Pub/sub publishing | Shares main client (publish doesn't block) |
| BullMQ | Job queues | Manages own connections via `createRedisConnection` |

```typescript
import { redisClient, redisPublisher, redisSubscriber, createRedisConnection } from '@template/db';

// Regular operations
const redis = redisClient();
await redis.get('key');

// WebSocket pub/sub
const pub = redisPublisher();
const sub = redisSubscriber();

// BullMQ creates its own
const bullConnection = createRedisConnection('Redis:BullMQ:Worker');
```

### Why Separate Connections?

- **Subscriber isolation**: `SUBSCRIBE` puts connection in pub/sub mode - can't run other commands
- **BullMQ requirement**: Queue and Worker need separate connections for reliability
- **Single main client**: All non-blocking operations share one connection (efficient)

---

## Namespaces

All Redis keys must use namespaces from `packages/db/src/redis/namespaces.ts`:

```typescript
import { redisNamespace } from '@template/db';

// Good
const key = `${redisNamespace.cache}:User:${id}`;
const lockKey = `${redisNamespace.lock}:job-singleton:${handlerName}:${key}`;

// Bad - hardcoded prefixes
const key = `cache:User:${id}`;  // Don't do this
```

### Current Namespaces

| Namespace | Prefix | Purpose |
|-----------|--------|---------|
| `bull` | `bull:*` | BullMQ job queues (managed by BullMQ) |
| `cache` | `cache:*` | Application cache (user lookups, tokens, etc.) |
| `job` | `job:*` | Job-system state: overflow flags (`job:overflow`), the slow lane's deferral list and idle clock |
| `ws` | `ws:*` | WebSocket pub/sub channels and data-stream seq counters (`ws:seq:{<stream>}`) |
| `otp` | `otp:*` | One-time passwords / verification codes |
| `session` | `session:*` | BetterAuth sign-in handshake sessions and one-time tokens (via secondaryStorage) |
| `limit` | `limit:*` | Rate limiting counters |
| `lock` | `lock:*` | Distributed locks via `makeLock`: `lock:<service>:<identifier>`, one key per identifier for a lock set (`identifiers: [...]`, e.g. upserting `findForUpdate`'s `lock:find-for-update:<Model:hash>`) |
| `lane` | `lane:*` | Supersede lane batons via `claimLane`/`watchLane`, on the queue's Redis; the superseded fact lives on the job's own hash, not under `lane:` |
| `cacheWritten` | `cachewritten:*` | When the value under a `cache:` key was written (epoch ms); set and cleared with the value, read by `checkCache` |
| `cacheGeneration` | `cachegeneration:*` | A `cache:` key's generation (`cachegeneration:<key>`); a clear moves it so a compute in flight skips its publish |
| `cacheQueued` | `cachequeued:*` | A rolling-cache target whose refresh is enqueued and has not taken its lock; read by `checkCache` as `queued` |
| `rollingCache` | `rollingcache:*` | Rolling-cache timers (`rollingcache:timer:<name>`), kept out of `cache:` so a flush never reschedules a refresh |

---

## Built-In Uses

### Cache (`cache:*`)

Application data caching with TTL. See [Cache Utilities](#cache-utilities).

```typescript
// Token lookup by hash (use object for non-ID fields)
cacheKey('token', { keyHash })         // → cache:token:keyHash:abc123

// User by email
cacheKey('user', { email })            // → cache:user:email:foo@example.com
```

### Sessions (`session:*`)

BetterAuth's `secondaryStorage` (in `apps/api/src/lib/auth.ts`). It holds only the sign-in handshake: a session lives at most 10 minutes and `jwtHandoffPlugin` deletes it as soon as it hands out the person's JWT, plus the 1-minute OAuth one-time tokens. No request outside `/api/auth` reads it ([AUTH.md](./AUTH.md#what-lives-where)).

```typescript
// In lib/auth.ts
secondaryStorage: {
  get: async (key) => {
    const value = await redisClient().get(`${redisNamespace.session}:${key}`);
    return value ? JSON.parse(value) : null;
  },
  set: async (key, value, ttl) => {
    await redisClient().setex(
      `${redisNamespace.session}:${key}`,
      ttl ?? 86400,
      JSON.stringify(value),
    );
  },
  delete: async (key) => {
    await redisClient().del(`${redisNamespace.session}:${key}`);
  },
  getAndDelete: async (key) => {
    const value = await redisClient().getdel(`${redisNamespace.session}:${key}`);
    return value ? JSON.parse(value) : null;
  },
  increment: (key, ttl) => incrementSecondaryStorageKey(key, ttl),
}
```

### Rate Limiting (`limit:*`)

Fixed windows, one atomic Lua `INCR` + first-hit `PEXPIRE` per rule (`incrementFixedWindows`).
A `rateLimit(rules)` middleware ANDs its rules — every bucket must be under its max — and 429s
with `Retry-After`. Redis down = fail open (warn + report, request allowed). A system probe (the
server's own re-check of a request already admitted, `isSystemProbe`) is never limited: a limited
re-check would be a check that never ran.

```typescript
// `${redisNamespace.limit}:${scope}:${windowMs}:${identity}`
`limit:api:principal:1000:user:${userId}`        // the user's JWT, or any token owned by / through the user
`limit:api:principal:1000:ip:${clientRateLimitBucketAddress}`        // anonymous fallback
`limit:api:space:1000:space:${spaceId}`          // Space / SpaceUser tokens
`limit:api:organization:1000:organization:${organizationId}`
`limit:auth:60000:ip:${clientRateLimitBucketAddress}`                // /api/auth/* per IP
```

Lua scripts are queries: each lives in its module's `queries/` folder (`lanes/queries/`, `lock/queries/`,
`redis/cache/queries/`, `middleware/rateLimit/queries/`), one script plus the function that evals it per file — the
`redis-lua-scripts-live-in-queries-folder` CI rule holds the line.

These are **identity** limits — abuse protection keyed on who is calling. A batch's sub-requests
are not counted (the batch request paid once; the skip keys on the registry-resolved batch
transaction, not the spoofable `x-batch-id` header). A **cost** limit — AI calls, anything that bounds
spend — is a separate detector that must still run inside a batch; it is not an `apiRateLimit` rule.

The identity a rule keys on is one of the functions in `apps/api/src/middleware/rateLimit/rateLimitKeys.ts`:
`userRateLimitKey` (the JWT's user, or the token's `userId`, so a user and every token owned by or through
them share one bucket and minting tokens buys nothing), `principalRateLimitKey` (`userRateLimitKey`, else the IP),
`organizationRateLimitKey` / `spaceRateLimitKey` (the token's organization or space) and `ipRateLimitKey` (the trusted
client IP bucketed to /64, `clientRateLimitBucketAddress`). A new limit picks one of these; it does not build its own key. Maxes resolve through `rateLimitMax(tier, c)`,
the seam for subscriptions / feature flags (INFRA-027) — never a column on Token, Organization or Space.

When `CLIENT_IP_HEADER` is set (for example `x-real-ip` on Railway, `fly-client-ip` on Fly.io,
or `cf-connecting-ip` behind Cloudflare), the API limiter, audit log and Better Auth read that
single-IP header alone and never fall back to `x-forwarded-for`. Missing or invalid addresses
retain the shared `unknown` bucket. When `CLIENT_IP_HEADER` is unset (Render, AWS ALB, Nginx),
`trustedClientAddress` reads the `TRUSTED_PROXY_HOPS`-th entry from the right (default `1`) of
`x-forwarded-for` (failing closed if the chain is shorter than `TRUSTED_PROXY_HOPS`, and falling
back to a valid `x-real-ip` only when `x-forwarded-for` is absent). Note that Better Auth's
built-in IP tracking only accepts a single-value `x-forwarded-for` header when `CLIENT_IP_HEADER`
is unset; set `CLIENT_IP_HEADER` on edges that provide a dedicated single-IP header, and keep
public traffic behind that edge.

### Job Coordination (`job:*`, `lock:*`)

Singleton job locks are `makeLock` locks on the queue's connection; BullMQ deduplication
(`deduplication: { id: <handler>-<key> }`) keeps a second job for the same key from being added at all
(see [JOBS.md](JOBS.md#singleton-job)):

```typescript
// Singleton job lock (prevents concurrent runs): keyed by lockKey(payload), else the cron row id
`${redisNamespace.lock}:job-singleton:${handlerName}:${key}`
`${redisNamespace.lock}:job-singleton:${cronJobId}`
```

### Supersede Lanes (`lane:*`)

Last-claim-wins batons for superseding jobs (`claimLane`/`watchLane`, in `@template/db`):

```typescript
// Superseding lane (holds the current holder's jobId; a different holder means the prior job was usurped)
`${redisNamespace.lane}:${handlerName}:${dedupeKey}`
```

### WebSocket Pub/Sub (`ws:*`)

Cross-server WebSocket broadcasting:

```typescript
// Pub/sub channel for all WS messages
const WS_CHANNEL = 'ws:broadcast';

// Messages include type: 'channel' | 'broadcast'
await pub.publish(WS_CHANNEL, JSON.stringify({ type: 'channel', target: 'org:123', event }));
```

Stream appends are published by a Lua script that also `INCR`s the stream's `ws:seq:{<stream>}`
counter, so every instance shares one sequence per stream (see
[WEBSOCKETS.md](WEBSOCKETS.md#sequence-numbers)).

### BullMQ (`bull:*`)

Managed by BullMQ internally. Queue name is `jobs`:

```typescript
// BullMQ keys look like:
// bull:jobs:waiting
// bull:jobs:active
// bull:jobs:completed
// bull:jobs:failed
```

---

## Cache Utilities

Located in `packages/db/src/redis/cache/`, one file per behaviour: `fetchThroughCache.ts`, `checkCache.ts`,
`clearCacheKeysMatchingPattern.ts`, `upsertCache.ts`, with `generation/` (clear cancels in-flight work), `queued/` (the
rolling-cache queued marker), `queries/` (the Lua scripts, each a typed function over `RedisEval`),
`telemetry/` and `rollingCache/`. The single-flight lock is a lock, so it lives in
`packages/db/src/lock/singleFlight/`.

### cacheKey() Builder

Standard key format: `cache:{accessor}:{field}:{value}[:{tags}][:{*}]`

```typescript
import { cacheKey } from '@template/db';

// String identifier = lookup by id
cacheKey('user', 'abc-123')                              // cache:user:id:abc-123

// Object identifier = lookup by specified field(s)
cacheKey('user', { email: 'foo@example.com' })           // cache:user:email:foo@example.com

// Composite key (sorted alphabetically)
cacheKey('organizationUser', { userId: 'u1', organizationId: 'o1' })
  // → cache:organizationUser:organizationId:o1:userId:u1

// With tags
cacheKey('user', 'abc-123', ['WithOrgs'])                // cache:user:id:abc-123:WithOrgs

// With wildcard
cacheKey('session', { userId: 'abc-123' }, [], true)     // cache:session:userId:abc-123:*
```

Identifier values are escaped (`*`, `?`, `[`, `]`, `\` and `%` become `%XX`), so data never reads
as a pattern; only the wildcard flag makes one.

### fetchThroughCache() Get-or-Set

```typescript
import { cache } from '@template/db';

const user = await fetchThroughCache(
  cacheKey('User', id),
  async () => db.user.findUnique({ where: { id } }),
  60 * 60  // Optional TTL (default: 24 hours)
);
```

Behavior:
- A cached value is always the not-deleted view: `fn` runs inside `db.withoutDeleted`, so a caller inside
  `db.withDeleted` (every superadmin route, any `?includeDeleted=true` request) reads and writes the
  shared key like any other caller, and nothing tombstone-inclusive is cached under it. A read that
  needs deleted rows goes to `db` directly, not through `fetchThroughCache()`. Rolling caches are read normally
- Returns the cached value if one exists, `null` included; a stored `undefined` reads as a miss
- Computes via fn() on cache miss; concurrent misses on one key compute once (single-flight)
- **Negative caching**: `null` is cached with a 1 min TTL (prevents thundering herd, allows quick discovery of new records). `undefined` is written with the same TTL but reads back as a miss, so it is recomputed every time
- Real values cached with provided TTL (default 24 hours)
- **Only the lock holder publishes.** A caller that does not hold the key's single-flight lock waits
  up to 10 seconds for the holder's value, then computes its own and returns it unpublished. A
  caller that cannot reach the lock or the generation (Redis failing) does the same. The publish
  eval itself checks that the single-flight lock still holds the caller's token (`lock.holder`): a
  pattern clear finds computes by their live locks, so one whose lock lapsed or was evicted before
  the clear's lock scan reached it was never cancelled and must not publish.
- **A clear cancels the publish.** The holder captures the key's generation before `fn` runs and
  publishes only if it has not moved. A value read before a `clearCacheKeysMatchingPattern` or an `upsertCache` is
  returned to its caller but never lands in the cache.

Telemetry: each call opens a `cache <accessor>` span labelled with its result, and reads count into
`cache.read` by accessor and result (`hit`, `miss`, `error`); an `upsertCache` span records `written`,
`kept` or `error`. A single-flight wait is timed into
`cache.lock.wait`; a publish skipped because a clear ran counts into `cache.publish.skipped`. Every
tag is the accessor, never the key, so cardinality stays bounded.

### fetchThroughCache() inside a transaction

Each outermost `db.txn` holds a cache overlay (`db.cacheOverlay()`), and `fetchThroughCache()` inside the
transaction reads through it:

- The first read of each key fixes its value for the transaction until a local write marks that key.
  Single and batch reads share the same overlay. Each reader gets a fresh copy, including after a
  shared cache change or expiry. Keys first read at different times can reflect different versions.
- On a hit, Redis already has the value. The overlay keeps the serialized payload so later reads
  can reuse it locally. Writing it back could extend its lifetime or overwrite a newer value.
  `commitEntries` requires both a generation and a positive TTL to publish, so either field
  below is enough to prevent a write.
  - `generation: null` means the transaction has no newly computed result to publish.
  - `ttlSeconds: 0` means there is no new Redis lifetime to assign. If the key has ten seconds
    left in Redis, its countdown continues. The local copy lasts until the transaction ends or
    a local write marks the key.
- On a miss, the transaction runs `fn` on its own client to produce the missing value. It records
  the key's generation before running `fn` so it can check at commit whether another writer
  invalidated the result. A rollback discards the local copy without publishing it.
- The clear-cache hook marks the keys a write invalidates (`queueCacheClear`, which calls
  `markCacheWritten`). A mark also drops any value the overlay holds for that key. A marked key skips the
  shared cache and recomputes, so the transaction reads its own writes. `markCacheWritten` throws
  outside `db.txn()`, where there is no overlay to mark, and refuses a `*` pattern: a pattern clear at
  commit cannot find a value another transaction computed and has not yet published, so that value
  would publish stale. A model whose write invalidates a family of keys lists them exactly. Pattern
  clears are for the admin clear-cache endpoint only.
- Each key has a serialized queue: a compute and its store run on it, and a mark waits on it. Batch
  sub-requests in one round share the transaction, so a sibling's compute that read before a write
  lands before that write's mark, and the mark removes it.
- There is no single-flight lock inside a transaction. A cache function only reads; one that writes
  would mark its own key and wait on itself.

When the transaction commits, its keys go to Redis in Lua calls that take many keys each
(`packages/db/src/redis/cache/queries/publishAtCommit.ts`, sent by `publishKeys`). A marked key is
cleared (value, write time, new generation), and a value the transaction computed is published only
if the key's generation is still the one read before the compute. An exact clear in between, from any
process, moves the generation, wins and leaves a miss. A key the transaction neither wrote nor computed a
publishable value for sends nothing. A rollback sends nothing. There is one call per group of keys,
and the script answers for each key, so the `cache.publish.skipped` counter and the large-write
metering stay per key. A Redis error fails the whole group. The two groups:

- Marked keys, before the transaction releases its held locks and before its
  `db.onCommit` batches, so a waiter on one of those locks never reads the value the write replaced.
  A failure here is loud: the clear may not have run,
  so `db.txn` throws it after its `db.onCommit` batches have run. A write that committed then reports
  an error, so a caller that retries on error must be idempotent.
- Keys the transaction only read, after the held locks are released, so a large batch
  does not hold them, and before the `db.onCommit` batches. The generation check
  makes the late publish safe against a write that commits in between and clears the key exactly,
  which is how the clear-cache hook clears. A failure leaves Redis as it was and only costs the
  warm-up, so it logs the error for each key in the call, counts `cache.publish.failed` for each and
  does not throw.

The full commit order is in [DATABASE.md § What Runs at Commit](./DATABASE.md#what-runs-at-commit).

`fetchThroughCache()` is for computes that take milliseconds to seconds and that a write hook clears. A compute
that takes minutes does not belong in a request: it runs in a job and is read directly (a rolling
cache), never computed in a request or its transaction.

### checkCache()

Read a key without computing it. Every write (`fetchThroughCache`, `upsertCache`) stores the write time beside the
value (`cachewritten:<key>`, same TTL, same Lua eval), and an exact `clearCacheKeysMatchingPattern` deletes both:

```typescript
import { checkCache } from '@template/db';

const check = await checkCache<Stats>(key, { freshForSeconds: 600 });
// { state: 'empty' }        nothing written, nobody computing, nothing queued
// { state: 'queued' }       nothing written yet, a refresh is enqueued and has not taken the lock
// { state: 'computing' }    nothing written yet, the key's single-flight lock is held
// { state: 'fresh' | 'stale', value, writtenAt, isComputing, isQueued }
```

`computedUnder` names a different single-flight lock to report `computing` from (a rolling cache
passes its target's key, so every result of one target computes under one lock). `singleFlightLock(key)`
is that lock, exported for a writer that computes outside `fetchThroughCache()`. A Redis failure throws rather
than reading as empty, so a caller that queues work on a miss doesn't pile work onto an outage.

### clearCacheKeysMatchingPattern()

Clear cache entries - supports exact keys and wildcard patterns:

```typescript
import { clearCacheKeysMatchingPattern } from '@template/db';

// Exact key
await clearCacheKeysMatchingPattern('cache:User:id:123');

// Wildcard pattern (uses SCAN, non-blocking)
await clearCacheKeysMatchingPattern('cache:User:*');
```

A clear also cancels computes in flight. An exact clear deletes the value and its write time and moves
the key's generation in one Lua call. A pattern clear first scans the single-flight locks under the
pattern and clears each of those keys the same way, so only the computes it matches are cancelled,
then scans and deletes the values. Either way a `fetchThroughCache()` compute that read before the clear skips
its publish, and the next caller recomputes. To drop one value you know is bad (a token the vendor rejected), read it with `checkCache`
and clear only if it is still that value: if a recompute is already running the key is empty, so the
clear is skipped and the caller's next `fetchThroughCache()` waits on the running one. A failed exact clear logs and returns 0; a failed pattern clear throws, because the caller
cannot tell which of its keys survived.

A pattern clear walks the whole keyspace twice, once for the locks and once for the values, 100 keys
per SCAN round trip: `SCAN ... MATCH` visits every key whatever the pattern, and lock keys
(`lock:cache-singleflight:<key>`) share no prefix with values, so one pass would mean `MATCH *` with
every key sent to the client. The locks in each scanned page are cancelled in parallel.

### Automatic Invalidation

Cache keys defined in the cache reference map are marked on mutations by a db hook in the transaction's cache overlay and cleared when it commits (see [fetchThroughCache() inside a transaction](#fetchthroughcache-inside-a-transaction)). See [HOOKS.md - Cache Invalidation](./HOOKS.md#cache-invalidation).

A write the hook never sees (a raw-SQL shift in the ordered-list helpers, rows a key change reaches by `ON UPDATE CASCADE` such as a space transfer) marks the same keys itself with `queueCacheClear(model, rows)` (`apps/api/src/hooks/cache/queueCacheClear.ts`), passing the rows as they were and as they are. It marks the keys in the transaction's cache overlay, so it must run inside `db.txn()` and the keys are cleared at commit. The hook calls it too.

A child whose change is a change to its parent names that parent in the parent edge registry (`packages/db/src/registries/parentEdges.ts`): an `Entitlement` write loads the row's target (tombstones included) and clears that target's keys, so a token, integration or member reads its entitlements fresh on the very next request.

#### Invalidation conventions

Correctness here is enforced by **discipline and tests, not by types** — nothing compiler-checks that a mutation clears the right keys. These rules are what keep it correct:

- **Reverse-reference map.** The map answers "given this changed record, which keys is it reachable by?" — so a write becomes a key *lookup*, not a search. Per cached model, return every key the record is read under (id, value lookups, and cross-entity tag keys).
- **One canonical key, or it drifts.** Always build keys with `cacheKey`, never hand-format. The domain (model/accessor) is normalized to the accessor, so a write keyed `'User'` and a clear keyed `'user'` resolve to the *same* key. Hand-built or differently-cased keys silently skip invalidation (Redis keys are case-sensitive).
- **One tool, every surface — kept sound by Previous ∪ Result.** The data is read under several surfaces (id, value lookups like email/slug, relationship/tag keys) — don't restrict to id-only or relation-only; build keys with the one `cacheKey` tool across all of them. Value keys move with the record, so the hook clears keys derived from **both** the previous and result rows — a value change drops its *old* key too. The tool matches the problem's surfaces; P∪R is what makes the value surfaces correct.
- **Invalidate on structure, not payload.** A record's payload change and its *linkage* change are different events. A payload update may *read* a relationship-reach cache (e.g. to fire a webhook); only a link change (a `CustomerRelationship`/subscription mutation) should *bust* it. Express this with different key sets per entry — e.g. `User` clears `user:id` but not `user:…:customerRelationshipsAsCustomer`; only `CustomerRelationship` clears the linkage.
- **Know what *not* to cache.** A read whose correct invalidation needs a relationship/graph walk (webhook subscriptions reached via `customerRelationship`) is fetched fresh, or cached only on the slow-moving *linkage* side. Caching it by affected-model can't be invalidated correctly — a missed clear is a stale read served silently.
- **Tests are the enforcement.** Because none of the above is compiler-checked, every cached entity needs a read-after-write test (cache under the call-site key → mutate → assert cleared). That test catches drift; nothing else does.

### Rolling Caches

A value computed from stored data only to serve it fast — a count, a rollup, a picker vocabulary read
on every load — is a **rolling cache**, not a table. A table of materialized values needs hand-written
invalidation for every way its inputs change, and each one missed is a stale read nobody notices. A
rolling cache recomputes on a fixed interval, and its entries outlive the wait for the next refresh,
every retry included, so a read always hits. There is no invalidation to write.

One definition declares its **input** (`targets`: what one refresh is for), its **outputs**
(`results`: every entry a refresh fills, each a function returning that entry's key) and the **job**
(`compute`: one pass that writes its results):

```typescript
import { cacheKey, db, makeRollingCache } from '@template/db';
import { WS_CHANNELS } from '@template/shared/ws';

export const spaceStats = makeRollingCache({
  name: 'spaceStats',                           // unique; a second registration throws
  intervalSeconds: 3600,                        // at least 300 (five coordinator ticks)
  targets: { model: 'Organization', args: { select: { id: true } } },
  results: {
    total: ({ id }) => cacheKey('spaceStats', id, ['total']),
    byName: ({ id, name }: { id: string; name: string }) =>
      cacheKey('spaceStats', { organizationId: id, name }, ['byName']),
  },
  compute: async ({ id }, { results, write, signal }) => {
    const spaces = await db.space.findMany({ where: { organizationId: id } });
    signal?.throwIfAborted();
    await write(results.total({ id }), spaces.length);
    for (const { name } of spaces) await write(results.byName({ id, name }), 1);
  },
  channel: ({ id }) => WS_CHANNELS.someRead.name(id), // optional: announce refreshes
});

// api (apps/api/src/jobs/fetchRollingCacheAndQueueRefreshWhenMissing.ts): name the result and pass its params; never build a key
const check = await fetchRollingCacheAndQueueRefreshWhenMissing(spaceStats, 'total', { id: organizationId });
// → { state: 'empty' | 'queued' | 'computing' | 'fresh' | 'stale', value?, writtenAt?, isComputing?, isQueued?, channel? }
```

- **Define it inline**, in the module that owns the data
  (`packages/db/src/redis/cache/rollingCache/makeRollingCache.ts` is the primitive). It registers itself on import, like a factory.
- **Register the module** in `apps/api/src/lib/rollingCaches.ts` (import-only). The worker imports
  that barrel and its coordinator refreshes every registered cache; the `rolling-caches-imported-by-worker-barrel`
  CI rule fails a definition missing from it.
- **`targets` is `{ model, args }`**, where `args` is that model's own Prisma `findMany` args — no
  shorthand of our own. Each returned row is one refresh job's payload and the argument to
  `compute`, typed by your `select`; select JSON-scalar columns, since the row crosses the queue as
  JSON (a BigInt throws, a Date arrives as a string). `distinct` is a real `DISTINCT` on Postgres.
  Resolution fails closed above `MAX_ROLLING_CACHE_TARGETS` (10,000) rather than refreshing a
  partial list. A cache with one value for the whole system omits `targets`; its result functions
  take no params.
- **Result params are one object** holding the target's selected fields plus whatever names the
  entry. `targetOf(params)` picks the `select: true` fields back out, so a reader can queue the
  target's refresh from what it already has. `targetKey(target)` (cache name + sorted target fields)
  is the target's identity: the leaf's supersede key and its single-flight lock.
- **Every result of a target is computed by one job, under one lock.** Don't split a pass that reads
  the same rows into two caches; give one cache two results.
- **Four times.** `intervalSeconds` is how often a pass starts: its timer starts with the pass, so
  passes start one interval apart however long their leaves take, and a pass that outlasts the
  interval delays the next to the first tick after it closes. `spreadSeconds` (default: half the
  interval, whole, less than the interval) is the window a pass spreads its leaves' starts across.
  `timeoutSeconds` (default: one interval) is how long one leaf attempt may run before it reports
  itself stuck. `ttlSeconds` (default: interval × (2 × `ROLLING_CACHE_LEAF_ATTEMPTS` + 2)) is how long
  an entry lives; registration throws unless it is longer than max(interval, pass) + one tick + pass,
  where a pass is spread + every attempt × timeout + the retry backoff
  (`ROLLING_CACHE_LEAF_BACKOFF_SECONDS`): an entry outlives every attempt of the next pass's leaf.
  Time a job waits in the queue (busy workers, slow-lane slots, stall recovery) is not in the bound.
- **A read never computes.** `fetchResult(result, params)` is `checkCache` on that result's key: `empty`,
  `queued` (a refresh is enqueued), `computing` (the target's lock is held), `fresh`, or `stale`
  (older than one scheduled refresh, with `isComputing` and `isQueued` beside it).
  `fetchRollingCacheAndQueueRefreshWhenMissing` (`apps/api/src/jobs/fetchRollingCacheAndQueueRefreshWhenMissing.ts`) is the api read: on `empty`, or
  `stale` with nothing computing or queued, it sets the target's queued marker and, only if it set
  it, enqueues the target's leaf, so N cold readers send one job. A failed enqueue clears the marker.
  It reads again and returns the cache's `channel` so a client knows where to wait.
- **`refresh(target)`** waits up to `timeoutSeconds` for the target's lock (else returns false), runs
  `compute` once, and holds the lock until the last write lands. `write` is `upsertCache` with
  `force` and the cache's TTL; a write after `signal` aborted is dropped, and a failed write throws so
  the leaf retries. `compute` gets the signal: check it between batches. An abort releases the lock
  at once, and a refresh whose signal aborted while it waited for the lock releases it without
  computing, so the refresh that superseded it does not wait on a compute whose writes are dropped. A
  refresh that wrote clears the target's queued marker; an aborted one leaves it for its retry, and a
  leaf that fails its last attempt clears it so the next reader can queue again.
- **Warm on boot.** The worker enqueues every registered cache's branch when it starts
  (`apps/api/src/jobs/warmRollingCaches.ts`), so a deploy that changed result keys is not cold until
  the next interval.
- **A written value is never null or undefined**: `fetchThroughCache()` keeps null for only a minute and reads
  undefined as a miss. Write an empty value of the shape instead.
- `rollingCacheByName(name)` throws for a name nothing registered; tests that define their own cache
  remove it with `unregisterRollingCache`.

Scheduling (root, branch and leaf jobs) is in [JOBS.md](JOBS.md#rolling-caches-root-branch-leaf).


---

## Testing

### In-Memory Mock

In test environment, all Redis operations use a shared in-memory mock:

```typescript
// In packages/db/src/redis/client.ts
if (isTest) {
  if (!__mock) __mock = new RedisMock() as unknown as Redis;
  return __mock;
}
```

`redisClient`, `redisPublisher`, and `createRedisConnection` return the same mock instance; `redisSubscriber` returns `redisClient().duplicate()` (same broker, separate mode).

### Test Isolation

```typescript
import { flushRedis } from '@template/db';

beforeEach(async () => {
  await flushRedis();  // Clear all keys between tests
});
```

`flushRedis()` throws if called outside test environment.

### Queue Mock

BullMQ queue is mocked in tests to avoid actual job processing:

```typescript
// tests/mocks/queue.ts
mock.module('#/jobs/queue', () => ({
  queue: {
    add: async (name: string) => ({ id: `mock-${++jobCounter}`, name }),
    getJobs: async () => [],
    redis: redisClient(),  // Uses same mock
  },
}));
```

---

## Error Handling

### Connection Errors

```typescript
redis.on('error', (err) => log.error(`[${name}] Error:`, err));
redis.on('connect', () => log.info(`[${name}] Connected`));
```

### Cache Fallback

Cache operations gracefully degrade when Redis is unavailable:

- **Read errors** in `fetchThroughCache()`: fall through to compute the value (Redis down = cache miss). `checkCache`
  throws instead, so a caller that queues work on a miss doesn't pile it onto an outage.
- **Write errors** outside a transaction: the publish is logged and the caller still gets its value.
  `upsertCache` returns `false`. Inside a transaction, a failed clear of a written key is thrown by
  `db.txn` after its `db.onCommit` batches, and a failed publish of a read-only key counts
  `cache.publish.failed` (see [fetchThroughCache() inside a transaction](#fetchthroughcache-inside-a-transaction)).
- **Clear errors**: an exact `clearCacheKeysMatchingPattern` logs and returns 0; a pattern `clearCacheKeysMatchingPattern` throws.
- **Compute errors**: Propagate normally (not swallowed)

### Key Validation

Cache utilities validate keys to catch bugs early:

```typescript
export const validateCacheKeyHasNoUndefined = (key: string): void => {
  if (key.includes('undefined')) {
    throw new Error(`Cache key contains 'undefined': ${key}`);
  }
};
```
