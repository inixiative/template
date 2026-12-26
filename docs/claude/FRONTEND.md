# Frontend Architecture

<!-- toc:start -->

## Contents

- [Where to Read](#where-to-read)
- [Stack](#stack)
- [State Management](#state-management)
- [App Differences](#app-differences)
- [Conventions](#conventions)
  - [Messages and dates](#messages-and-dates)
  - [Page conventions](#page-conventions)

<!-- toc:end -->

React apps on TanStack Router, one shared Zustand store, and ReBAC checks on the client. This page is the index; each topic has its own doc.

## Where to Read

| Topic | Doc |
|-------|-----|
| File routes, layouts, guards, nav config, page access, navigating | [FRONTEND/ROUTING_NAVIGATION.md](FRONTEND/ROUTING_NAVIGATION.md) |
| Generated SDK, `apiQuery` / `apiMutation`, optimistic mutations, data hooks | [FRONTEND/API_CLIENT.md](FRONTEND/API_CLIENT.md) |
| UI primitives, settings, modals, pages | [FRONTEND/COMPONENTS.md](FRONTEND/COMPONENTS.md) |
| AppShell, TenantContextSelector, Sidebar, overlays, theme | [FRONTEND/THEME_LAYOUT.md](FRONTEND/THEME_LAYOUT.md) |
| Sign-in, OAuth callback, auth slice | [FRONTEND/AUTH.md](FRONTEND/AUTH.md) |
| Permission checks in components and nav | [PERMISSIONS.md](PERMISSIONS.md#frontend-checks) |
| Store slices | [ZUSTAND.md](ZUSTAND.md) |
| Guided flows | [FLOWS.md](FLOWS.md) |
| Live channels and data streams | [WEBSOCKETS.md](WEBSOCKETS.md) |
| The three apps and tenant contexts | [APPS.md](APPS.md) |

## Stack

```
┌─────────────────────────────────────────────┐
│ Apps: web, admin, superadmin                │
│ ├─ TanStack Router (file routes)            │
│ ├─ Nav config (app/config/nav)              │
│ └─ Thin routes mounting @template/ui pages  │
├─────────────────────────────────────────────┤
│ Shared Packages                             │
│ ├─ @template/sdk (generated client, types)  │
│ └─ @template/ui (components, hooks, store,  │
│    pages, guards)                           │
└─────────────────────────────────────────────┘
```

**All three apps share:**
- TanStack Router (file-based routing)
- One Zustand store, `useAppStore` from `@template/ui/store`
- BetterAuth client with bearer tokens
- ReBAC permission checks (Permix) in the permissions slice
- `@template/ui` components and pages

## State Management

**One shared store, composed once and reused by all apps.** Web, admin, and superadmin all import the same `useAppStore` from `@template/ui/store` — there is no per-app store. The store composes **6 slices**. Superadmin differs not by dropping a slice but by being user-context-first: it never forces tenant behavior.

- **auth** - User, organizations, spaces, spoof, sign-in / sign-up / logout
- **tenant** - Current context (`public` / `user` / `organization` / `space`) and page records
- **permissions** - Permix instance and `check(model, record, action)`
- **navigation** - Router `navigate`, nav config, current route match, `navigateKeepingSearchParams`, active flow
- **ui** - Theme, loading, app identity (name, logo, description)
- **client** - TanStack Query client and the API websocket

```typescript
import { useAppStore } from '@template/ui/store';

const user = useAppStore((state) => state.auth.user);
const context = useAppStore((state) => state.tenant.context);
const logout = useAppStore((state) => state.auth.logout);
```

Full slice reference: [ZUSTAND.md](ZUSTAND.md).

## App Differences

| Feature | Web | Admin | Superadmin |
|---------|-----|-------|------------|
| **TenantContextSelector** | ✅ Yes | ✅ Yes | Locked |
| **Multi-tenant** | ✅ Yes | ✅ Yes | ❌ No (user + public contexts only) |
| **Spoof controls** | ✅ Yes | ✅ Yes | ❌ No |
| **Navigation** | Consumer actions | Operator actions | Platform management |
| **Nav Config** | `apps/web/app/config/nav/` | `apps/admin/app/config/nav/` | `apps/superadmin/app/config/nav/` |
| **Store** | shared `useAppStore` | shared `useAppStore` | shared `useAppStore` (user-context first) |

**Web (Consumer):** dashboard, organizations, spaces, users, segments, inquiries, settings.

**Admin (Operator):** the same set without segments, for operators of organizations and spaces.

**Superadmin (Platform):** dashboard, projects, users, communications, settings.

More on the apps: [APPS.md](APPS.md).

## Conventions

### Messages and dates

Pagination and SearchableSelect keep English copy in a sibling `*.localization.ts` file. Use `defineLocalization` from `@template/shared/localization` for a block of messages. Give the block a stable ID independent of its filename and preserve the key when wording changes. Use a fresh key when the meaning changes. The UI test scans the apps and packages for duplicate IDs and checks that shipped blocks contain only English.

```ts
const invite = defineLocalization({
  id: 'ui.invite',
  locales: { en: {
    email: { label: 'Email address', hint: 'Use your work address' },
    sent: '{count, plural, one {# invitation sent} other {# invitations sent}}',
  } },
});

const copy = resolveLocalization(invite);
const sent = makeMessageFormatter(copy.sent);
sent({ count: 2 });
```

Use `useLocalization(block)` in React. English is the interface language even if the browser prefers another. For independently localized content, pass a locale explicitly. For example, a Canadian French block can override only a placeholder. The label can come from French and a missing hint from English. Empty strings stay empty.

Parse incoming record text with `localizedContentSchema` so braces stay literal. Use `localizationSchema` for ICU messages, which must match English parameters. Keep the result under the same permissions and cache key as the owning record. Interpolate whole messages and render as text. Keep URLs, form values and rule paths independent of wording.

Use `dateDisplay.instant` for a timestamp shown as a date and `dateDisplay.timestamp` when the time matters, as in the email log. The default uses the browser's formatting locale and time zone. A caller that already has an explicit locale and time zone can use `makeDateDisplay(locale, timeZone)` from `@template/shared/dates`. Use `calendarDate` for a date without a time so a viewer west of UTC sees the same day. Keep form input serialization separate.

### Page conventions

- Compose state as store slices; never add a per-app store ([ZUSTAND.md](ZUSTAND.md)).
- Web and admin are tenant-context aware; superadmin is user-context first and never forces a tenant.
- Gate pages through the nav config's `access` and actions through `permissions.check`; don't hand-roll role checks. Platform `superadmin` bypasses checks in the permissions slice.
- Protect layouts with `redirectToLoginUnlessAuthenticated` / `redirectAuthenticatedUserAwayFromPublicPage` from `@template/ui/guards`.
- Put shared UI and pages in `@template/ui`; app routes stay thin.
- Keep every page and component to 300 lines at most, and aim for 150. Biome's `noExcessiveLinesPerFile` (`biome.json`) fails the check above 300; tests are exempt. Split by what the reader sees: a page is its title, its tabs and the sections it puts together, and a section's cards, rows and forms are files of their own ([COMPONENTS.md](FRONTEND/COMPONENTS.md#package-organization)).
