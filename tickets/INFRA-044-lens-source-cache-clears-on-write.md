# INFRA-044 — A write to a source model clears (or rebuilds) the lens source caches that read it

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Medium · **Related:** INFRA-042, FEAT-020

## Context

**Template today:** lens source option sets are not cached server-side. `sourceQueryValues`
(`packages/db/src/utils/sourceQueryValues.ts`) queries the database on every call, the rolling-cache
registry (`apps/api/src/lib/rollingCaches.ts`) is empty, and `cacheKeysByModel` has no lens-source keys.
The only cache is client-side (`staleTime: Infinity` in `useEmailRuleSurface`). So this ticket is the
design for when the template adds a server cache.

**With a server cache:** option sets cached per tenant on a timer go stale on a write, so writes to the
tables rules name by id must clear them, through the existing `registerClearCacheHook` +
`cacheKeysByModel`. The save gate can then read through the cached reader.

## Shape

0. **Template first step:** cache option sets server-side through the rolling-cache registry, then the
   steps below.
1. **Key lens source caches so a row can name them:** `(tenant, model, query hash)`, cleared by the
   `(tenant, model)` prefix.
2. **Register source models in `cacheKeysByModel`.** A write to a model any lens sources (segments,
   tags, maps, …) clears that tenant's entries for that model. This is the existing hook,
   with no new registry.
3. **Cancel in-flight rebuilds on pattern clears.** Done in the template by INFRA-046: an exact
   clear moves the key's generation, and a pattern clear first finds the computes in flight by their
   single-flight locks and moves each one's generation, so a rebuild started before the commit skips
   its publish. A compute inside a transaction takes no single-flight lock, so a pattern clear does
   not reach it; its commit-time publish checks only the generation it read.
4. **Rebuild instead of clear, where asked.** Some caches are expensive to rebuild on the next read
   (the rolling dictionary). A cache declares `onWrite: 'clear' | 'rebuild'`. `rebuild` enqueues the
   existing refresh job (singleton per key) on commit instead of deleting the key, so a reader never
   pays the cold miss. A write during a refresh must cause exactly one more, and steady writes must not
   keep restarting it: today the queued mark clears only when a refresh ends, and a new job replaces the
   running one. First user: the field value dictionary in FEAT-020.

## Decided (Aron, 2026-10-26)

Clearing on write comes first. The next read after a write is cold, and that is accepted. `rebuild`
(step 4) is the follow-up, and so are per-model keys where the keys are per tenant.

## Definition of done

- Lens source caches keyed and cleared by `(tenant, model)` through `cacheKeysByModel`.
- The `onWrite` declaration, with `rebuild` riding the rolling-cache refresh job.
- A test: create a sourced row; the next read of the source's values offers it.
