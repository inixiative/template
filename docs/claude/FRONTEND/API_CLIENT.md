# Frontend API Client and Data Hooks

<!-- toc:start -->

## Contents

- [Generated SDK](#generated-sdk)
- [apiQuery and apiMutation](#apiquery-and-apimutation)
  - [Context Queries](#context-queries)
- [Optimistic Mutations](#optimistic-mutations)
- [Data Hooks](#data-hooks)
  - [Architecture](#architecture)
  - [queryCapabilitiesFromOpenApi](#querycapabilitiesfromopenapi)
  - [usePaginatedData — Page-Number Pagination](#usepaginateddata--page-number-pagination)
  - [useInfiniteData — Infinite Scroll](#useinfinitedata--infinite-scroll)
  - [Table and Pagination](#table-and-pagination)
  - [Scroll Restoration — useScrollState](#scroll-restoration--usescrollstate)
  - [Section Hash — useSectionHash](#section-hash--usesectionhash)
  - [Infinite Scroll Trigger — useInfiniteScrollTrigger](#infinite-scroll-trigger--useinfinitescrolltrigger)
  - [State Persistence](#state-persistence)
- [Form Helpers](#form-helpers)
  - [useDebounce](#usedebounce)
  - [useValidateUniqueness](#usevalidateuniqueness)
  - [Batched Queries (`apiBatchQuery`, `usePrefetchBatchQueries`)](#batched-queries-apibatchquery-useprefetchbatchqueries)
- [Testing](#testing)
- [Key Files](#key-files)

<!-- toc:end -->

How the apps call apps/api: the generated SDK, the fetch wrappers, optimistic mutations, and the server-data hooks behind tables and feeds. See [FRONTEND.md](../FRONTEND.md) for the index.

## Generated SDK

The API client is a standalone package, `@template/sdk`, generated from the OpenAPI spec by hey-api (`@hey-api/openapi-ts`) plus `packages/sdk/scripts/generateSdkTree.ts`. It emits `sdk.gen.ts` (flat operation functions), `types.gen.ts`, `schemas.gen.ts`, TanStack Query helpers (`@tanstack/react-query.gen.ts`, e.g. `organizationReadQueryKey`), and `sdkTree.gen.ts` (the versioned module-rooted `sdk` tree built from the `x-version`, `x-module`, `x-submodel`, `x-operation`, `x-many`, `x-namespace`, and `x-static` OpenAPI extensions stamped by `toOpenApi`, where `sdk.v1.*` addresses v1 explicitly and top-level `sdk.*` resolves directly to the latest version), all re-exported from `@template/sdk`.

```bash
bun run --cwd packages/sdk generate:sdk  # regenerate from openapi.gen.json
# or refresh spec + regenerate in one step:
bash scripts/generate-sdk.sh
```

**Location:** `packages/sdk/src/`

It lives outside `@template/ui` so non-UI consumers can call apps/api without importing a UI package. Route and spec generation: [API_ROUTES.md](../API_ROUTES.md).

## apiQuery and apiMutation

**Location:** `packages/ui/src/lib/apiQuery.ts`, `apiMutation.ts`, `makeAuthenticatedApiFetch.ts`

Both wrap an SDK call in `makeAuthenticatedApiFetch`, which:

- adds `Authorization: Bearer <token>` and `x-spoof-user-email` when spoofing;
- points the client at `VITE_API_URL`, fills `:id` path params, and bracket-encodes nested query params (`serializeBracketQuery`);
- throws on error responses by default;
- unwraps the API envelope: `{ data: { data, pagination } }` → `{ data, pagination }`.

`apiQueryOptions(op, options?)` pairs an `sdk` GET leaf (`{ fn, queryKey }`) into `{ queryKey, queryFn }` with a single call. When the backend route declares `public: true, static: true` (`x-static: true`), `sdk` stamps `static: true` on the leaf and `apiQueryOptions` / `apiBatchQuery` automatically attach `{ meta: { public: true, static: true }, staleTime: Infinity, gcTime: Infinity }`; whenever the API's `x-api-version` response header changes, `makeAuthenticatedApiFetch` automatically invalidates all `meta.static === true` queries:

```typescript
import { sdk } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';

const organizationQuery = apiQueryOptions(sdk.organization.read, { path: { id } });

<Skeleton query={organizationQuery}>{(organization) => …}</Skeleton>
```

Pages and components read through `Skeleton`, which handles loading and failure ([COMPONENTS.md § Loading states](COMPONENTS.md#loading-states)); hooks may call `useQuery`. Use `apiQuery(op)` directly only when building a custom query wrapper around `op.queryKey`.

`apiMutation(op, boundOptions?)` returns a `mutationFn` that takes the request options as its variables (with optional `boundOptions` merged underneath):

```typescript
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

const mutation = useMutation({
  mutationFn: apiMutation(sdk.organization.create),
});

await mutation.mutateAsync({ body: { name, slug } });
```

### Context Queries

A page that shows the same list in user, organization, and space contexts resolves the owner once with `ownerOperationTarget` (`packages/ui/src/lib/ownerOperationTarget.ts`) and indexes into the generated `sdk` tree (`sdk[module][submodel][operation]`):

```typescript
import { sdk } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';

export const sentInquiryContextQueries = (context: TenantContext, params?: InquiryQueryParams) => {
  const { module, path } = ownerOperationTarget(context);
  return inquiryQuery(
    apiQueryOptions(
      sdk[module].inquiry.sentMany,
      path ? { path, query: params?.query } : { query: params?.query },
    ),
  );
};

const slot = sentInquiryContextQueries(tenant.context, { query });
```

A context with no matching owner throws. Existing maps: `lib/{token,webhook,integration,segment,customerRelationship,project,setting}ContextQueries.ts`, `packages/ui/src/lib/inquiries/contextQueries.ts`, `packages/ui/src/lib/email/*Queries.ts`.

## Optimistic Mutations

**Location:** `packages/ui/src/hooks/useOptimisticMutation.ts`

**Every mutation is optimistic by default.** A create, update, delete or request (an inquiry) from the UI goes through `useOptimisticMutation`, so the screen changes at once and rolls back on error. A plain `useMutation` needs a stated reason, for example a mutation whose result can't be predicted before the server answers. Write the reason beside it in the PR, not in a comment. Inquiry mutations have their own optimistic hooks in `packages/ui/src/hooks/inquiry/` (`useCreateInquiryMutation`, `useResolveInquiryMutation`, …).

Why: the user sees the change instantly, and one wrapper owns snapshot, rollback, reconcile and invalidation, so pages don't each hand-roll `onSuccess: invalidate`.

`useOptimisticMutation({ mutationFn, targets, mutationOptions? })` applies each target's `optimisticUpdate` to its query on mutate, rolls back on error, runs the target's `reconcile` with the response on success, and invalidates the target query on settle (unless `invalidateOnSettled: false`). `targets` can be a function of the variables.

For list queries, `createOptimisticListTarget({ queryKey, operation, optimisticExtras?, itemFromResponse?, itemId?, listKey? })` builds the target. `operation` is `'create' | 'update' | 'delete'`; the item id comes from `variables.path.id`, the fields from `variables.body`. A create inserts a placeholder row and replaces it with the response item; it goes first, on the first page, because the API lists newest first. The target names the list, not one page of it: every cached page of that list changes and rolls back together. A page's total follows its own rows; the other pages' totals catch up when the list refetches on settle. A filtered copy of the list is left alone and refetched. Pass `itemId` to a delete whose route id sits on a nested record (removing a member takes the `organizationUser` id, while the row is the user), and `listKey` when `data` holds several named lists (`{ data: { organization, platform } }`). For the page of one record, `createOptimisticRecordTarget({ queryKey })` merges `variables.body` into it.

```typescript
const deleteMutation = useOptimisticMutation({
  mutationFn: apiMutation(sdk.organization.delete),
  targets: [createOptimisticListTarget({ queryKey: listQueryKey, operation: 'delete' })],
});

deleteMutation.mutate({ path: { id: org.id } });
```

**A rejected save keeps the page and what was typed.** Mutations never throw into rendering: the optimistic change rolls back, `MutationCache` shows the toast, and the form stays as the user left it, ready to correct and send again. So a form clears or closes only in the `onSuccess` it passes to `mutate`, never right after calling it:

```typescript
createMutation.mutate({ body }, { onSuccess: () => setIsModalOpen(false) });
```

- A dialog with fields is mounted only while it is open (`{isModalOpen && <CreateTokenModal … />}`), so closing it discards them and nothing clears them by hand.
- Pass the dialog `isSaving`. It blocks a second submit, and `Modal` can't be dismissed until the save ends; otherwise a late success would close whichever dialog is open by then.
- An edit form keeps only the fields the user changed and reads the rest from the query (`ProfileFormCard`). Copying the query into state with an effect loses the edit, because the rollback runs the effect again. Its `onSuccess` drops only the edits it sent, so text typed while the save runs stays.

Why: throwing replaced the whole page with an error card, and clearing on submit made a rejected save cost the user everything they had typed.

## Data Hooks

Server data primitives for search, filter, sort, pagination, infinite scroll, scroll restoration, and section navigation. These hooks are presentation-agnostic — they work with Table, card grids, feeds, or any renderer.

### Architecture

```
queryCapabilitiesFromOpenApi(operationId)     → ListQueryCapabilities (searchable fields, orderable fields, enums)
    ↓ (auto-derived from queryKey[0]._id)
useListSearchFilterAndOrderState(config)      → shared search/filter/sort state + filterQuery
    ↓
usePaginatedData(query, options?)             → filters + capabilities + page/pageSize + scroll restore + URL sync
useInfiniteData({ queryKey, queryFn, ... })   → filters + capabilities + TanStack infinite query + scroll restore
    ↓
ListFilters + Table / Pagination / any renderer
```

Supporting hooks (used internally or standalone):
- `useScrollState` — per-element scroll position in history.state
- `useSectionHash` — root-level URL hash ↔ visible section sync
- `useInfiniteScrollTrigger` — IntersectionObserver sentinel for load-more
- `useInfiniteDataQuery` — low-level TanStack Query infinite wrapper

### queryCapabilitiesFromOpenApi

Builds the data configuration from the OpenAPI spec's query metadata.

**Location:** `packages/ui/src/lib/queryCapabilitiesFromOpenApi.ts`

```typescript
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib/queryCapabilitiesFromOpenApi';

const config = queryCapabilitiesFromOpenApi('adminOrganizationReadMany');
// { searchableFields, orderableFields, enumFilters, defaultOrderBy, canSearch, canOrder }

queryCapabilitiesFromOpenApi('operationId', {
  defaultOrderBy: [{ field: 'createdAt', direction: 'desc' }],
  canSearch: false, // default: true when the operation has searchable fields
  canOrder: true,
});
```

### usePaginatedData — Page-Number Pagination

**Location:** `packages/ui/src/hooks/usePaginatedData.ts`

A list endpoint answers with 10 rows unless asked for more, so a page that reads one without paging hides the 11th row. Pass the list's query through this hook, and give `query` to `Skeleton` and `pagination` to `Table`:

```typescript
const paginatedWebhooks = usePaginatedData(webhookContextQueries(context).readMany);

<Skeleton query={paginatedWebhooks.query}>
  {(webhooks) => (
    <Table columns={columns} data={webhooks?.data ?? []} pagination={paginatedWebhooks.pagination} … />
  )}
</Skeleton>
```

- `pagination` is undefined while the whole list is in view at 20 rows a page, so a short list shows no controls. They stay when the user picks a larger page, so the choice can be undone.
- The current rows stay until the next page arrives. They are never carried over to another list, such as the next organization's or another search.
- When the list changes on the same screen, by a filter or another owner, it starts on page 1, and a page that no longer exists (its last row was removed) becomes the last one that does.
- The page is kept in `history.state`, so leaving the screen and going back opens the page it was left on. It is not in the URL unless asked: one page can hold several lists.
- Optimistic targets and invalidation keep using the list's own `queryKey`, without a page.

Search, filters and sorting go into the same query. `capabilities` (`searchableFields`, `orderableFields`, `enumFilters`) are derived automatically from the SDK slot's `queryKey[0]._id` via `queryCapabilitiesFromOpenApi`; pass `config` only when overriding defaults (`defaultOrderBy`, `canSearch`, `canOrder`):

```typescript
const list = usePaginatedData(apiQueryOptions(sdk.admin.inquiry.readMany), {
  sectionId: 'inquiries', // scroll restore + section hash
  shareableUrl: true,     // ?page=3&search=acme in URL
});

<ListFilters
  list={list}
  searchLabel="Search inquiries"
  searchPlaceholder="Search inquiries…"
  filters={[
    { field: 'type', label: 'Filter by type', allLabel: 'All types', labels: INQUIRY_TYPE_LABELS },
    { field: 'status', label: 'Filter by status', allLabel: 'All statuses' },
  ]}
/>
<Skeleton query={list.query}>
  {(page) => (
    <Table
      …
      pagination={list.pagination}
      sort={list.sort}
      {...list.layoutProps}
    />
  )}
</Skeleton>
```

`<ListFilters>` (`packages/ui/src/components/primitives/ListFilters.tsx`) wires debounced search, static SDK enum selects (auto-narrowed per route from OpenAPI `enumFilters`, with optional custom `labels`), optional DB-backed `sourceValues` selects (`sourceValues?: QuerySlot<{ data: SourceValues[] }>`), and optional extra inline controls via `children`.

Options: `config?`, `sectionId?`, `shareableUrl?`, `scrollRestore?`, `defaultPageSize?`. Returns: `query`, `capabilities`, `hasFilters`, `pagination`, `sort`, `search`, `filters`, `orderBy`, `page`, `pageSize`, `setSearch`, `setFilter`, `toggleOrderBy`, `setPage`, `setPageSize`, `reset`, `layoutProps`, `sectionId`, `scrollRef`. Add `sortKey` on sortable `Table` columns and pass `sort={paginated.sort}` (also returned by `useInfiniteData`) to cycle `none → asc → desc → none`.

### useInfiniteData — Infinite Scroll

```typescript
import { useInfiniteData } from '@template/ui/hooks';

const feed = useInfiniteData({
  queryKey: sdk.admin.organization.readMany.queryKey(),
  queryFn: (page, filterQuery) => fetchOrgPage({ ...filterQuery, page }), // returns one page
  sectionId: 'orgFeed',
});

<Table
  columns={columns}
  data={feed.data}
  keyExtractor={(a) => a.id}
  infiniteScroll={feed.infiniteScrollProps}
  {...feed.layoutProps}
/>
```

`config` is optional and auto-derived from `queryKey[0]._id` when an SDK query key is passed. Returns the filter state plus `capabilities`, `hasFilters`, `data`, `pageCount`, `total`, `isLoading`, `isError`, `isFetchingNextPage`, `hasNextPage`, `fetchNextPage`, `infiniteScrollProps`, `layoutProps`.

### Table and Pagination

`Table` (`packages/ui/src/components/primitives/Table.tsx`) is a dumb renderer. It takes either `pagination` (fixed pages) or `infiniteScroll` (`{ onLoadMore, hasMore, isLoading }`), plus optional `maxHeight` + `scrollRef` (viewport scroll with a sticky header), `sectionId`, and `onRowClick`. Each item's `<tbody>` gets `data-key={keyExtractor(item)}` for deep linking via `#usersTable.usr_abc123`. Props: [COMPONENTS.md](COMPONENTS.md#table).

`Pagination` (`packages/ui/src/components/primitives/Pagination.tsx`):

```typescript
<Pagination
  currentPage={3}
  totalPages={10}
  onPageChange={setPage}
  totalRecords={200}
  pageSize={20}
  onPageSizeChange={setPageSize}
/>
```

Numbered page buttons with ellipsis collapse, first/last/prev/next, a per-page selector, and a "Showing X–Y of Z" record count.

### Scroll Restoration — useScrollState

**Location:** `packages/ui/src/hooks/useScrollState.ts`

Persists scroll position to `history.state` per element. Back/forward restores position. Fresh navigation starts at top.

```typescript
// Viewport container:
const scrollRef = useRef<HTMLDivElement>(null);
useScrollState({ id: 'usersTable', scrollRef });

// Window scroll:
useScrollState({ id: 'mainFeed' });

// With data loading:
useScrollState({ id: 'table', scrollRef, ready: !isLoading });

// Disable:
useScrollState({ id: 'table', enabled: false });
```

### Section Hash — useSectionHash

**Location:** `packages/ui/src/hooks/useSectionHash.ts`

Mount once at the app root. Auto-discovers `data-section` elements via MutationObserver. Updates URL hash to the most visible section.

```typescript
// App root:
const { activeSection, scrollToSection } = useSectionHash();

// Any component — just add the attribute:
<section data-section="teamMembers">...</section>
```

Deep linking with dot notation:
- `#usersTable` → scrolls to `[data-section="usersTable"]`
- `#usersTable.usr_abc123` → scrolls to `[data-key="usr_abc123"]` within that section
- `#usersTable.3` → scrolls to the 4th `[data-key]` child (0-indexed fallback)

Use kebab-case for section IDs (they become URL hash fragments, e.g. `create-token`, `member-connect-slack`). `useSectionOpen(sectionId)` returns `[open, setOpen]` for a collapsible section tied to the hash.

### Infinite Scroll Trigger — useInfiniteScrollTrigger

**Location:** `packages/ui/src/hooks/useInfiniteScrollTrigger.ts`

IntersectionObserver sentinel. Works with viewport containers and window scroll.

```typescript
const sentinelRef = useInfiniteScrollTrigger({
  onLoadMore: fetchNextPage,
  hasMore: true,
  isLoading: false,
  rootMargin: '200px',
});

<div>
  {items.map(item => <Card key={item.id} />)}
  {hasMore && <div key={items.length} ref={sentinelRef} />}
</div>
```

An IntersectionObserver reports a change only, so a sentinel that stays in view (a short page on a tall screen) would never load the next page. The `key` and the `hasMore` condition give it a new sentinel after each page that added items and when more items appear. `Table` does this itself.

### State Persistence

| State | Where | When |
|-------|-------|------|
| page, pageSize, search, orderBy | `history.state` (always) | Back/forward nav |
| page, pageSize, search, orderBy | URL params (opt-in `shareableUrl`) | Shared links |
| scroll position | `history.state` per `scroll:{id}` | Back/forward nav |
| section hash | URL `#hash` | Deep linking |

`history.state` is per history entry. Multiple data views on one page each get independent keys: `data:{list}` from the list's own query, `scroll:{sectionId}` from its section.

## Form Helpers

### useDebounce

**Location:** `packages/ui/src/hooks/useDebounce.ts`

Debounce only inputs that hit the backend (a network search, a fetch-triggering field). In-memory filtering of an already-loaded list stays undebounced.

```typescript
const debouncedSlug = useDebounce(slug, 300);
const search = useDebouncedCallback((query: string) => setQuery(query), 300); // has .cancel()
```

### useValidateUniqueness

**Location:** `packages/ui/src/hooks/useValidateUniqueness.ts`

Checks whether an organization or space value is taken by reading it through the `lookup` query param; a 404 means available.

```typescript
const { isAvailable, isChecking } = useValidateUniqueness('organization', 'slug', debouncedSlug, {
  excludeId: org?.id,
});

<Button disabled={!isAvailable || isChecking}>Create</Button>
```

`CreateOrganizationModal` combines both: it derives the slug from the name until edited, debounces it, and shows checking / available / taken.

### Batched Queries (`apiBatchQuery`, `usePrefetchBatchQueries`)

**Location:** `packages/sdk/src/batch/` (`batchQuery`: builds a batched request from an SDK function, sends nothing), `packages/ui/src/lib/batch/` (`apiBatchQuery`, `fetchBatchResults`, `prefetchBatchQueries`, `usePrefetchBatchQueries`: sending the batch and filling the cache), `packages/ui/src/lib/masterData/` (the first user).

A page that needs several reads at once prefetches them as one `POST /api/v1/batch/execute` (`strategy: 'allowFailures'`), and each read still owns its own React Query cache entry, invalidation and fallback fetch (R-2026-11-18-10). The batch only prefetches: React Query does the rest.

```ts
const integrations = apiBatchQuery(sdk.me.integration.readMany, { query: { pageSize: 1000 } });

usePrefetchBatchQueries([integrations, signets, pools]);

<Skeleton query={integrations}>{(data) => …}</Skeleton>
```

- **`apiBatchQuery(op, options?)`** returns `{ path, queryKey, queryFn }`: the path and key from the SDK's `batchQuery(op.fn, options)`, and `queryFn: apiQuery(op)`, so the batched path, the key and the fallback fetch all come from one `sdk` GET leaf. Put `meta`, `staleTime` and `gcTime` beside it on the same object; the batch and `useQuery` both read them from there.
- **`batchQuery(sdkFunction, options)`** (SDK) runs the SDK function against a recording client, so the path (path parameters, `bracketQueryString` query) is built as a real call builds it, and returns `{ path, headers?, queryKey }`. Every string in the path and query is passed through `escapeBatchReferencesInUrlValue` first, so user text shaped like `<<0.0.body.data.id>>` reaches the route as that text and never as a reference to another answer, and any other `<<` or `>>` reaches it unchanged (BATCH.md § References in SDK-built paths). Request headers ride along on the batch entry, built with hey-api's `mergeHeaders` as a real call builds them and escaped with `escapeBatchInterpolation`, since the server reads header values raw. The key is the SDK function's own generated `<operationId>QueryKey(options)` (the spec's `operationId` for the recorded URL), so it is always the key a `useQuery` over the same function and options would use. It throws for a non-GET function before any request, and for an operation with no generated query key.
- **`prefetchBatchQueries(queryClient, queries)`** runs `prefetchQuery` for every query, with its own `meta`, `staleTime` and `gcTime`, and React Query decides which of them fetch: a fresh entry does not, one already fetching shares that fetch, and nothing runs while the browser is offline. The queries whose fetch React Query actually starts join one batch, sent on the next timer tick, so fetches resumed together (back online) share it too; only the queries passed in can join. A second prefetch of a query already in flight waits on that fetch. Each entry is answered by what the batch said for it: a 2xx `{ data: object | array }` seeds the cache, a 4xx becomes that query's error (it is the route's own answer, the same one a lone request would get; the client's `retry` then retries it on its own exactly as it would a lone query), and a missing entry, a 5xx or a failed batch falls back to the query's own `queryFn`. A fetch React Query has cancelled (a clear, a logout, an invalidate) stops there and sends nothing. A hook that mounts while the batch is in flight joins that fetch through React Query's own dedupe; after the batch settles, every later run of that query (a refetch, an invalidate, a retry) uses its own `queryFn`. Never throws. A query with no `staleTime` of its own takes the client's default; one with `staleTime: 0` is refreshed by the batch every time the batch runs.
- **`fetchBatchResults(requests)`** sends `POST /api/v1/batch/execute` through `apiMutation`, so the batch carries the same JWT and spoof header as every other request and the API applies them to each inner request. Past `batchLimits.requestsPerRound` (`@template/shared/utils`, the limit the route enforces) it sends one batch per 50 in parallel; a batch that fails leaves only its own entries unanswered.
- **`usePrefetchBatchQueries(queries)`** calls `prefetchBatchQueries` during render, as React Query's `usePrefetchQuery` does, so the fetches have started before any child renders and a layout above `<Outlet />` answers its readers with one batch. It runs once per mount, and again when the set of query keys or the spoofed user changes.

Master data is the first user: `MASTER_DATA_QUERIES` in `registry.ts` holds the static-per-deploy `/api/v1/<model>/info` catalogs (`contact`, `inquiry`, `segment`, `setting`, `webhookSubscription`, with a `TEMPLATE ABOVE` extension marker), each marked `meta: { public: true }` so logout and spoof keep them. `<MasterDataPrefetcher />` (mounted before `<Outlet />` in `apps/{web,admin,superadmin}/app/routes/_authenticated.tsx`) prefetches them, each entry carrying infinite `staleTime` and `gcTime`, and each reader hook (`useContactInfo`, `useInquiryInfo`, `useSegmentInfo`, `useWebhookSubscriptionInfo`) is `useQuery` over its entry. `settingCatalogQueryOptions` is the `setting` entry read as the setting trees, for a `Skeleton`, or through `useSettingCatalog` where the page carries on without it.

## Testing

Run from `packages/ui` (requires `bunfig.toml` for happy-dom preload):

```bash
cd packages/ui && bun run test
```

Or via root: `bun run test:fe`. Data hook coverage lives next to the code: `queryCapabilitiesFromOpenApi.test.ts`, `buildFilterQuery.test.ts`, `dataStatePersistence.test.ts`, `useInfiniteDataQuery.test.ts`, `useInfiniteScrollTrigger.test.ts`, `Pagination.test.tsx`, `useOptimisticMutation.test.ts`, `makeAuthenticatedApiFetch.test.ts`, `masterData.test.tsx`, `fetchBatchResults.test.ts`; `prefetchBatchQueries.test.ts`; the SDK's `batchQuery` in `packages/sdk/src/batch/batchQuery.test.ts`; bracket encoding in `@template/shared/bracketQuery`.

## Key Files

- `packages/sdk/src/` — generated client
- `packages/ui/src/lib/{apiQuery,apiQueryOptions,apiMutation,makeAuthenticatedApiFetch,ownerOperationTarget,queryCapabilitiesFromOpenApi}.ts`
- `packages/sdk/src/batch/batchQuery.ts`
- `packages/ui/src/lib/batch/{apiBatchQuery,fetchBatchResults,prefetchBatchQueries,usePrefetchBatchQueries}.ts`
- `packages/ui/src/lib/masterData/{registry,useMasterData}.ts`
- `packages/ui/src/hooks/useOptimisticMutation.ts`
- `packages/ui/src/hooks/{useListSearchFilterAndOrderState,usePaginatedData,useInfiniteData,useInfiniteDataQuery,useInfiniteScrollTrigger,useScrollState,useSectionHash}.ts`
- `packages/ui/src/hooks/{useDebounce,useValidateUniqueness}.ts`
- `packages/ui/src/components/primitives/{Table,Pagination}.tsx`
