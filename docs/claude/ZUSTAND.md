# Zustand State Management

<!-- toc:start -->

## Contents

- [Architecture](#architecture)
- [1. AuthSlice](#1-authslice)
  - [State](#state)
  - [Actions](#actions)
    - [initialize()](#initialize)
    - [refreshMe()](#refreshme)
    - [signIn(method) / signUp(method)](#signinmethod--signupmethod)
    - [setStrategy(strategy)](#setstrategystrategy)
    - [setSpoof(email)](#setspoofemail)
    - [logout()](#logout)
  - [Usage Patterns](#usage-patterns)
- [2. PermissionsSlice](#2-permissionsslice)
  - [State](#state)
  - [Actions](#actions)
    - [installPermissionsForUser(me)](#installpermissionsforuserme)
    - [check(model, record, action)](#checkmodel-record-action)
    - [clear()](#clear)
  - [Usage Patterns](#usage-patterns)
- [3. TenantSlice](#3-tenantslice)
  - [State](#state)
  - [Actions](#actions)
  - [Usage Patterns](#usage-patterns)
- [4. QueryClientAndWebsocketSlice](#4-queryclientandwebsocketslice)
  - [State](#state)
  - [Actions](#actions)
    - [connectQueryClientToWebsocket(queryClient)](#connectqueryclienttowebsocketqueryclient)
  - [Live queries](#live-queries)
  - [Usage Patterns](#usage-patterns)
- [5. UISlice](#5-uislice)
  - [State](#state)
  - [Actions](#actions)
- [6. NavigationSlice](#6-navigationslice)
  - [State](#state)
  - [Actions](#actions)
- [7. EditorsSlice](#7-editorsslice)
  - [Composite Key](#composite-key)
  - [Single-Source Registry & Secret Rejection](#single-source-registry--secret-rejection)
  - [State & Actions](#state--actions)
- [Access Patterns](#access-patterns)
  - [Reading State](#reading-state)
  - [Calling Actions](#calling-actions)
  - [Selecting Data](#selecting-data)
  - [Outside React Components](#outside-react-components)
- [Slice Dependencies](#slice-dependencies)
- [DevTools](#devtools)
- [Best Practices](#best-practices)
  - [1. Slice Composition](#1-slice-composition)
  - [2. Selectors](#2-selectors)
  - [3. Actions](#3-actions)
  - [4. Type Safety](#4-type-safety)
  - [5. Side Effects](#5-side-effects)
- [Adding or Removing a Slice](#adding-or-removing-a-slice)
  - [Adding a New Slice](#adding-a-new-slice)
  - [Removing a Slice](#removing-a-slice)
- [File Reference](#file-reference)

<!-- toc:end -->

Composable state slices with Zustand for consistent state management across all frontend apps.

## Architecture

**One shared store, composed once and reused by all apps.** The store is built in
`packages/ui/src/store/index.ts` and consumed via `@template/ui/store`. Web,
admin, and superadmin all import the same `useAppStore` — there is no per-app
store composition.

The store composes **seven slices** in order. It starts with QueryClientAndWebsocket,
then adds Auth, Editors, Navigation, Permissions, Tenant and UI.

```typescript
// packages/ui/src/store/index.ts
import { createAuthSlice } from '@template/ui/store/slices/auth';
import { createEditorsSlice } from '@template/ui/store/slices/editors';
import { createQueryClientAndWebsocketSlice } from '@template/ui/store/slices/queryClientAndWebsocket';
import { createNavigationSlice } from '@template/ui/store/slices/navigation';
import { createPermissionsSlice } from '@template/ui/store/slices/permissions';
import { createTenantSlice } from '@template/ui/store/slices/tenant';
import { createUISlice } from '@template/ui/store/slices/ui';
import type { AppStore } from '@template/ui/store/types';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

export const useAppStore = create<AppStore>()(
  devtools((...a) => ({
    ...createQueryClientAndWebsocketSlice(...a),
    ...createAuthSlice(...a),
    ...createEditorsSlice(...a),
    ...createNavigationSlice(...a),
    ...createPermissionsSlice(...a),
    ...createTenantSlice(...a),
    ...createUISlice(...a),
  }), { name: 'SharedAppStore' }),
);
```

`AppStore` is the intersection of all slice types
(`packages/ui/src/store/types/index.ts`):

```typescript
export type AppStore = QueryClientAndWebsocketSlice & AuthSlice & EditorsSlice & NavigationSlice & PermissionsSlice & TenantSlice & UISlice;
```

Apps consume it directly:

```typescript
// apps/web/app/main.tsx — createAppQueryClient wires the QueryClient into the store
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
const queryClient = createAppQueryClient();

// any app component
const theme = useAppStore((state) => state.ui.theme);
```

**Why Zustand?**
- Simple, minimal API
- No boilerplate (vs Redux)
- TypeScript-first
- DevTools support
- Slice composition pattern

**Shared slice creators** in `packages/ui/src/store/slices/*` (`@template/ui/store/slices/*`) ensure:
- Consistent state shape across apps
- Reusable logic
- Single source of truth

---

## 1. AuthSlice

**Location:** `packages/ui/src/store/slices/auth.ts` (type: `packages/ui/src/store/types/auth.ts`)

### State

```typescript
{
  client: BetterAuthClient;                         // the one BetterAuth client, created by the slice
  user: User | null;                                // /me minus memberships
  organizations: Record<string, Organization> | null; // keyed by id
  organizationUsers: Record<string, OrganizationUser> | null; // keyed by organizationId
  spaces: Record<string, Space> | null;             // keyed by id
  spaceUsers: Record<string, SpaceUser> | null;     // keyed by spaceId
  strategy: AuthStrategy;                           // { type: 'login' } | { type: 'embed'; parentOrigin? }
  spoofUserEmail: string | null;                    // who we are spoofing (sent as a header)
  spoofingUserEmail: string | null;                 // the real superadmin, from x-spoofing-user-email
  twoFactorAction: TwoFactorAction | null;
  isAuthenticated: boolean;
  isEmbedded: boolean;
  isInitialized: boolean;
}
```

Memberships are dictionaries, not arrays. `/me` is fetched and hydrated by
`fetchAndHydrateMe` (`packages/ui/src/lib/auth/fetchAndHydrateMe.ts`), which also calls
`permissions.installPermissionsForUser(me)`.

### Actions

#### initialize()

Runs once (no-op when `isInitialized`). If a bearer token is stored, fetches `/me`,
hydrates auth + permissions and authenticates the websocket. On a refused session (`isSessionRefusedError`), it logs out; other errors are rethrown
without logging out. Sets `isInitialized` unless an error is rethrown. Called by the `redirectToLoginUnlessAuthenticated` / `redirectAuthenticatedUserAwayFromPublicPage`
route guards.

#### refreshMe()

Re-fetches `/me` and re-hydrates (after a membership or profile change).

#### signIn(method) / signUp(method)

Unified auth entry points (`AuthMethod`: email, oauth, saml; see
[AUTH.md](AUTH.md)). Email sign-in hydrates `/me` immediately; OAuth hydrates on the
callback route. Both return a `SignInResult` and hydrate only when it is
`'authenticated'`.

#### setStrategy(strategy)

```typescript
auth.setStrategy({ type: 'embed', parentOrigin: 'https://parent.com' });
auth.setStrategy({ type: 'login' });
```

Sets `isEmbedded` from the strategy type.

#### setSpoof(email)

Sets `spoofUserEmail` (or `null` to exit), re-hydrates `/me` as the spoofed user and
re-identifies the websocket.

#### logout()

Signs out of this browser: clears the JWT, auth state, permissions and websocket identity,
calls `tenant.switchToPublicContext()` and navigates to `/login`. It makes no server call; the API keeps no
session to end. Ending every JWT on every device is `POST /api/v1/me/rotateJwts`.

### Usage Patterns

```typescript
const user = useAppStore((state) => state.auth.user);
const isAuth = useAppStore((state) => state.auth.isAuthenticated);
const logout = useAppStore((state) => state.auth.logout);
await logout();
```

---

## 2. PermissionsSlice

**Location:** `packages/ui/src/store/slices/permissions.ts`

### State

```typescript
{
  permissions: {
    permix: Permix;
    check: (model: AccessorName, record: HydratedRecord, action: ActionRule) => boolean;
    installPermissionsForUser: (me: UserWithRelations) => Promise<void>;
    clear: () => void;
  }
}
```

### Actions

#### installPermissionsForUser(me)

Called by `fetchAndHydrateMe`. Builds a fresh Permix with the user as its actor and
`setSuperadmin(isSuperadmin(me))`, applies `permissionEntryForOwnUser`, then
`permissionEntryForOrganizationRole` per `organizationUsers` row and `permissionEntryForSpaceRole` per
`spaceUsers` row (role + entitlements, the `/me` response's entries built from each member's Entitlement rows), mirroring the backend setup. The store then takes the new Permix, so nothing of the previous user stays.

#### check(model, record, action)

ReBAC check (`rebac/check` over `schemaMap`) against the hydrated record:

```typescript
const canManage = permissions.check('organization', org, 'manage');
```

#### clear()

Replaces `permix` with a fresh instance (called on logout).

### Usage Patterns

```typescript
const permissions = useAppStore((state) => state.permissions);
<Button show={permissions.check('organization', org, 'manage')}>Edit</Button>

```

---

## 3. TenantSlice

**Location:** `packages/ui/src/store/slices/tenant.ts`

### State

```typescript
{
  context: {
    type: 'public' | 'unscoped' | 'user' | 'organization' | 'space';
    organization?: Organization;
    space?: Space;
  };
  viewedRecords: ViewedRecords;
}
```

- **context**: the app-level context shown in the TenantContextSelector.
- **viewedRecords**: the record a page is about, passed to nav `access` checks.

### Actions

| Action | Effect |
|---|---|
| `switchToPublicContext()` | `{ type: 'public' }` |
| `switchToUnscopedContext()` | `{ type: 'unscoped' }` (authenticated, no tenant chosen; navigate to an unscoped route) |
| `switchToUserContext()` | `{ type: 'user' }` (personal) |
| `switchToOrganizationContext(organizationId)` | Looks up `auth.organizations`; returns `false` if missing |
| `switchToSpaceContext(spaceId)` | Looks up `auth.spaces` and its organization; returns `false` if either is missing |
| `setViewedRecords(viewedRecords)` / `clearViewedRecords()` | Set or reset `viewedRecords` |

`useSyncTenantContextWithUrlAndAuthorizeRoute` keeps context and the `?org=` / `?space=` URL params in sync
and falls back to a context the nav config authorizes.

### Usage Patterns

```typescript
const tenant = useAppStore((state) => state.tenant);
tenant.switchToUserContext();
tenant.switchToOrganizationContext('org-123');
tenant.switchToSpaceContext('space-456');
```

`TenantContextSelector` reads `tenant` and `auth` from the store itself; it takes only
`locked`, `onManageOrganizations` and `className`.

---

## 4. QueryClientAndWebsocketSlice

**Location:** `packages/ui/src/store/slices/queryClientAndWebsocket.ts` (type: `packages/ui/src/store/types/queryClientAndWebsocket.ts`)

Holds the TanStack `QueryClient` and the API websocket. The store is the home for the
query client so it can be reached outside React.

### State

```typescript
{
  queryClient: QueryClient | null;   // set at app boot
  websocket: ApiWebsocket;      // live-query channels and data streams
  connectQueryClientToWebsocket: (queryClient: QueryClient) => void;
}
```

### Actions

#### connectQueryClientToWebsocket(queryClient)

Called by `createAppQueryClient()` (`packages/ui/src/lib/createAppQueryClient.ts`), which
each app's `main.tsx` uses. It subscribes the query cache: an observer added to a data-stream
query opens the stream, one added to a registered live query subscribes its `channelKey`;
removing the observer closes or unsubscribes.

### Live queries

`createQueryClientAndWebsocketSlice` derives the `ws(s)://` URL from `VITE_API_URL`, builds the
`ApiWebsocket` (`createApiWebsocket`), and on reconnect invalidates live queries to recover
invalidations missed while disconnected. The slice hands the websocket the query client it writes
to (`currentQueryClient`); nothing under `lib/ws` imports the store, so the store and the websocket do not
import each other. Live-query registration lives in
`@template/shared/ws` (`WS_CHANNELS`, `channelKey`); the connect is driven by
`useApiWebsocket` (see [WEBSOCKETS.md](WEBSOCKETS.md)).

### Usage Patterns

```typescript
const queryClient = useAppStore((state) => state.queryClient);
queryClient?.invalidateQueries({ queryKey: ['organizations'] });
```

---

## 5. UISlice

**Location:** `packages/ui/src/store/slices/ui.ts`

### State

```typescript
{
  theme: 'light' | 'dark' | 'system';  // default 'system'
  projectName: string;   // VITE_PROJECT_NAME
  appName: string;       // VITE_APP_NAME
  shortName: string;     // VITE_APP_SHORT_NAME
  logo: string;          // VITE_APP_LOGO_URL (optional)
  description: string;   // VITE_APP_DESCRIPTION
  pendingConfirmation: PendingConfirmation | null;  // the confirmation on screen, if any
}
```

### Actions

| Action | Effect |
|---|---|
| `setTheme(theme)` | Sets the preference (used by `ThemeSelector`) |
| `confirm(confirmation)` | Shows a [confirmation](FRONTEND/COMPONENTS.md#confirmations) and resolves to the answer. One already open is answered no. Components call it through `useConfirmation()`, which also answers no when the component leaves the page |
| `answerConfirmation(isConfirmed)` | Answers the open confirmation and closes it |

`useThemePersistence` (in each `__root.tsx`) loads `theme` from `localStorage` on mount and
writes it back on change.

---

## 6. NavigationSlice

**Location:** `packages/ui/src/store/slices/navigation.ts`

### State

```typescript
{
  navigate: ((options: { to: string; search?: Record<string, string>; hash?: string; replace?: boolean }) => void) | null;
  navConfig: NavConfig | null;
  currentRouteMatch: RouteMatch | null;
  flowId: string | null;
}
```

### Actions

| Action | Effect |
|---|---|
| `setNavigate(fn)` | Stores the TanStack Router `navigate` |
| `setNavConfig(config)` | Stores the app's nav config |
| `setCurrentRouteMatch(match)` | Set by `useSyncTenantContextWithUrlAndAuthorizeRoute` |
| `navigateKeepingSearchParams(to, policy)` | Navigate, carrying search params by policy |
| `setFlowId(id)` | The active flow, carried as `?flow=` (see [FLOWS.md](FLOWS.md)) |

`navigateKeepingSearchParams` policies:
- `'context'`: keep `org` / `space`, plus `spoof` and `flow`;
- `'spoof'`: keep only `spoof` and `flow`;
- `'all'`: keep every current search param.

Kept search params win over the target's own query on conflicts; the current hash is kept unless the target sets one.

`useRegisterNavigation(navConfig)` in each app's `__root.tsx` wires `setNavigate` and
`setNavConfig`, so code outside components can navigate.

---

## 7. EditorsSlice

**Location:** `packages/ui/src/store/slices/editors.ts` (registry: `packages/ui/src/store/editors/registry.ts`, drafts: `packages/ui/src/store/editors/drafts/*`, draft keys: `packages/ui/src/store/editors/draftKeys.ts`, constructor: `packages/ui/src/store/editors/makeEditorSlice.ts`, key: `packages/ui/src/store/editors/editorKey.ts`, field brand: `packages/ui/src/store/editors/editorField.ts`, type: `packages/ui/src/store/types/editors.ts`)

Per-model in-memory draft and undo/redo history for authored and entitlement-bearing models. Keeps unsaved edits across route navigation and tenant switches without React context providers. Never store secrets, passwords, or credentials in `editors`.

### Composite Key

Every entry is addressed by a deterministic composite `EditorKey`:

```typescript
import { EDITOR_DRAFT, editorKey } from '@template/ui/store';

// Existing record
const existingKey = { ownerKey, id: template.id };

// New unsaved draft scoped to its owner (and typed polymorphic/junction party + optional discriminator)
const draftKey = { ownerKey, id: EDITOR_DRAFT };
const inquirySourceKey = {
  ownerKey,
  id: EDITOR_DRAFT,
  party: 'source',
  discriminator: { type: 'updateSpace' },
};
```

`editorKey(key)` serializes `[kind, ownerKey, recordId, party, normalizedDiscriminator]` via `JSON.stringify` (sorting `discriminator` entries by key name like `cacheKey`, dropping `undefined`, keeping `null` distinct), so drafts stay isolated across owners, parties, providers, families, inquiry types, and record revisions without colliding with UUIDv7 record IDs. When an editor's model is registered in `PolymorphismRegistry`, `party` narrows automatically to `PolymorphicPartyOf<Model>` (e.g., `'source' | 'target'` on `Inquiry`).

### Single-Source Registry & Secret Rejection

Every editor namespace is declared once in `EDITOR_REGISTRY` (`packages/ui/src/store/editors/registry.ts`) with `defineEditor<Draft, Model, Input?>({ model, emptyDraft, secretFields? })`. Per-namespace `emptyDraft` factories live under `packages/ui/src/store/editors/drafts/`. `EditorsNamespaces` types, `createEditorsSlice`, `editorEmptyDraft(namespace, overrides?)`, and `clearAll()` all derive directly from `EDITOR_REGISTRY` — adding a model is one entry, and `clearAll()` cannot miss it. `useEditor(namespace, { ownerKey, id: EDITOR_DRAFT })` defaults to `emptyDraft` when `baseline` is omitted (loaded records with a string `id` still require an explicit `baseline`). Clean (`!isDirty`) entries automatically follow a newer refreshed server `baseline`, while dirty entries preserve unsaved edits.

Registered namespaces: `emailTemplate`, `emailComponent`, `segment`, `integration`, `integrationResource`, `project`, `projectIntegration`, `projectIntegrationResource`, `token`, `inquiry`, and `inquiryResolution`.

**Secrets never enter Zustand (two-layer invariant):**
- **Store backstop:** `makeEditorSlice` derives forbidden keys from `sensitiveFieldsOf(model)` (`SENSITIVE_FIELDS`), `encryptedKeyNamesForModel(model)` (`ENCRYPTED_MODELS`), and `definition.secretFields`, recursively walking plain objects and arrays in `update` and `markSaved` and throwing if any secret field is present.
- **UI primitive guard:** `useEditor` returns `EDITOR_FIELD`-branded binders (`textField`, `valueField`, `checkboxField`) that spread directly onto standard inputs (`<Input>`, `<SlugInput>`, `<Select>`, `<Checkbox>`) without coupling core `<Input>` to Zustand. Dedicated `<PasswordInput>` forbids `EDITOR_FIELD` at both compile time and runtime — keep secrets in local React `useState`.

### State & Actions

Each model namespace (built with `makeEditorSlice(name, definition, set, get, options?)`) stores `records: Record<string, EditorEntry<T>>` lazily on first edit — untouched records never enter Zustand. Each entry holds a linear version timeline:

`{ key, versions, index, savedIndex, baseline, versionStartedAt, isDirty }`

- `update(key, patch, { baseline?, commit?, now? })` — creates `[baseline, next]` lazily on the first real edit. Edits within `coalesceMs` (default `5_000` ms) at the tip of `versions` (and not sitting on `savedIndex`) update `versions[index]` in place (popping the tip if edited back to `versions[index - 1]`). Editing from an earlier `index` erases forward history (`versions.slice(0, index + 1)`). Pass `{ commit: true }` to force a distinct checkpoint immediately. History is capped at `maxVersions` (default `500`), shifting `index` and `savedIndex` when oldest versions drop while pinning the saved version at index `0` once it reaches the front.
- `undo(key)` / `redo(key)` — moves `index - 1` / `index + 1` and recomputes `isDirty` against `baseline`.
- `reset(key, toIndex?)` — jumps `index` to `toIndex ?? savedIndex` (preserving other versions in the array; if `savedIndex` was pruned by branching, appends `baseline` and sets `index = savedIndex`).
- `markSaved(key, saved, submitted?)` — records `savedIndex = index` and updates `baseline` without wiping earlier versions (so `undo` steps back past saves and flips `isDirty` back to `true`). Reconciles concurrent in-flight edits when `submitted` is passed.
- `remove(key)` / `clear()` — explicitly drops one entry (and its history) or the namespace.
- `editors.clearAll()` — loops `EDITOR_REGISTRY` and is called by `AuthSlice` beside `clearAuthenticatedQueries` on logout, login/signup/OAuth, spoof, and `refreshMe` user-ID change. Tenant switches keep owner-keyed drafts intact.

In React components, use `useEditor(namespace, key, baseline)` from `@template/ui/hooks` to read `value` (falling back to `baseline` when untouched), bind controls (`textField`, `valueField`, `checkboxField`, plus `<ExpirySelect>`), and call `update` / `undo` / `redo` / `reset` / `markSaved` / `remove`. Render `EditorControls` (`@template/ui/components/primitives`) for the shared Undo / Redo / Reset / Cancel / Save footer.

**Modal Cancel vs. Close semantics:** dismissing a modal via `onClose` (X button, Escape, or backdrop click) preserves the draft in `editors`; clicking the bottom **Cancel** button via `EditorControls` (or completing a `EDITOR_DRAFT` create) calls `editor.remove()` then `onClose()`.

---

## Access Patterns

### Reading State

```typescript
// Single value
const user = useAppStore((state) => state.auth.user);

// Multiple values — an object selector needs useShallow (zustand v5), or it re-renders forever
import { useShallow } from 'zustand/react/shallow';
const { user, isAuthenticated } = useAppStore(
  useShallow((state) => ({ user: state.auth.user, isAuthenticated: state.auth.isAuthenticated })),
);

// Entire slice
const auth = useAppStore((state) => state.auth);
```

### Calling Actions

```typescript
// Get action
const logout = useAppStore((state) => state.auth.logout);
await logout();

// Direct call
useAppStore.getState().auth.logout();

// In event handler
<button onClick={() => useAppStore.getState().auth.logout()}>
  Logout
</button>
```

### Selecting Data

**Prefer selectors** for derived state to avoid unnecessary re-renders:

```typescript
// ❌ Bad - rerenders on any auth change
const auth = useAppStore((state) => state.auth);
const userName = auth.user?.name;

// ✅ Good - only rerenders when user.name changes
const userName = useAppStore((state) => state.auth.user?.name);
```

### Outside React Components

```typescript
// Access store outside React
import { useAppStore } from '@template/ui/store';

const state = useAppStore.getState();
const user = state.auth.user;
const canEdit = state.permissions.check('organization', org, 'manage');

// Call actions
await useAppStore.getState().auth.initialize();
```

---

## Slice Dependencies

```
AuthSlice ──┬──> PermissionsSlice (setup on /me, clear on logout)
            ├──> EditorsSlice (clearAll on logout, user switch, and spoof)
            ├──> TenantSlice (switchToPublicContext on logout)
            ├──> QueryClientAndWebsocketSlice (websocket identity)
            └──> NavigationSlice (navigate to /login on logout)

TenantSlice ───> AuthSlice (reads organizations/spaces)

NavigationSlice ───> AuthSlice (reads spoofUserEmail)

PermissionsSlice, QueryClientAndWebsocketSlice, UISlice (standalone)
```

**Cross-slice access** is safe via `get()` in slice creators:

```typescript
export const createAuthSlice: StateCreator<AppStore, [], [], AuthSlice> = (set, get) => ({
  auth: {
    logout: async () => {
      set(/* clear auth */);
      get().tenant.switchToPublicContext(); // Access other slice
    },
  },
});
```

---

## DevTools

**Enabled once in the shared store (all apps share it):**

```typescript
devtools((...a) => ({ ...slices }), { name: 'SharedAppStore' })
```

**Access:** Redux DevTools extension in browser

**Features:**
- Inspect state
- Time-travel debugging
- Action tracking
- State diff visualization

---

## Best Practices

### 1. Slice Composition

**DO:** Compose slices in the shared store type:
```typescript
export type AppStore = QueryClientAndWebsocketSlice & AuthSlice & EditorsSlice & NavigationSlice & PermissionsSlice & TenantSlice & UISlice;
```

**DON'T:** Create app-specific slices or per-app stores — the store is composed once in `@template/ui/store` and shared by all apps

**DON'T:** Hold shared state in a React context provider. Put it on a slice, the way the open confirmation is `ui.pendingConfirmation`.

### 2. Selectors

**DO:** Use narrow selectors:
```typescript
const userName = useAppStore((state) => state.auth.user?.name);
```

**DON'T:** Select entire slices unless needed:
```typescript
const auth = useAppStore((state) => state.auth); // Rerenders on any auth change
```

### 3. Actions

**DO:** Keep actions in slices:
```typescript
setTheme: (theme) => set((state) => ({ ui: { ...state.ui, theme } }))
```

**DON'T:** Mutate state outside slices:
```typescript
// ❌ Never do this
useAppStore.getState().auth.user = newUser;
```

### 4. Type Safety

**DO:** Export and use slice types:
```typescript
import type { AuthSlice } from '@template/ui/store/types';
```

**DON'T:** Use `any`:
```typescript
const auth: any = useAppStore((state) => state.auth); // ❌
```

### 5. Side Effects

**DO:** Handle side effects in actions:
```typescript
logout: () => {
  set(/* clear state */);
  get().tenant.switchToPublicContext(); // Side effect in action
}
```

**DON'T:** Handle side effects in components:
```typescript
// ❌ Component handles side effect
const logout = () => {
  auth.logout();
  tenant.switchToPublicContext(); // Should be in logout action
};
```

---

## Adding or Removing a Slice

### Adding a New Slice

1. **Create the slice type:**
   ```typescript
   // packages/ui/src/store/types/mySlice.ts
   export type MySlice = {
     mySlice: {
       data: string;
       setData: (data: string) => void;
     };
   };
   ```

2. **Create the slice creator:**
   ```typescript
   // packages/ui/src/store/slices/mySlice.ts
   import type { AppStore } from '@template/ui/store/types';
   import type { MySlice } from '@template/ui/store/types/mySlice';
   import type { StateCreator } from 'zustand';

   export const createMySlice: StateCreator<AppStore, [], [], MySlice> = (set) => ({
     mySlice: {
       data: '',
       setData: (data) => set((state) => ({ mySlice: { ...state.mySlice, data } })),
     },
   });
   ```

3. **Add to the shared store + AppStore type:**
   ```typescript
   // packages/ui/src/store/types/index.ts — add MySlice to the intersection
   export type AppStore = QueryClientAndWebsocketSlice & ... & MySlice;

   // packages/ui/src/store/index.ts — spread the creator
   ...createMySlice(...a),
   ```

   All apps pick it up automatically through `@template/ui/store`.

### Removing a Slice

1. Remove the creator spread from `packages/ui/src/store/index.ts`
2. Remove from the `AppStore` intersection in `packages/ui/src/store/types/index.ts`
3. Delete the slice + type files
4. Search codebase for usage and remove

---

## File Reference

```
packages/ui/src/store/
├── editors/
│   ├── drafts/             # Per-namespace emptyDraft factories
│   ├── draftKeys.ts        # Shared composite EditorKey builders
│   ├── editorHistory.ts    # Pure version-history, reconciliation, and stale-baseline helpers
│   ├── editorKey.ts        # EDITOR_DRAFT symbol, EditorKey, deterministic editorKey()
│   ├── editorValidators.ts # Secret-field rejection and polymorphic party key validation
│   ├── makeEditorSlice.ts  # Generic per-model editor namespace constructor
│   └── registry.ts         # Single-source EDITOR_REGISTRY & derived types
├── slices/
│   ├── queryClientAndWebsocket.ts # QueryClientAndWebsocketSlice (QueryClient + websocket)
│   ├── auth.ts         # AuthSlice
│   ├── editors.ts      # EditorsSlice
│   ├── navigation.ts   # NavigationSlice
│   ├── permissions.ts  # PermissionsSlice
│   ├── tenant.ts       # TenantSlice
│   └── ui.ts           # UISlice
├── types/
│   ├── queryClientAndWebsocket.ts, auth.ts, editors.ts, navigation.ts, permissions.ts, tenant.ts, ui.ts
│   └── index.ts        # AppStore intersection + re-exports
└── index.ts            # Composes useAppStore (shared by all apps)

packages/ui/src/lib/createAppQueryClient.ts  # Builds the QueryClient and calls connectQueryClientToWebsocket

apps/{web,admin,superadmin}/app/
└── main.tsx            # const queryClient = createAppQueryClient()
```
