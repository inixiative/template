# Frontend Components

<!-- toc:start -->

## Contents

- [Package Organization](#package-organization)
- [Standard Conditional Props](#standard-conditional-props)
- [UI Primitives](#ui-primitives)
  - [Button](#button)
  - [Input & Label](#input--label)
  - [Card](#card)
  - [Table](#table)
  - [Avatar](#avatar)
  - [EmptyState](#emptystate)
  - [Loading states](#loading-states)
  - [DropdownMenu](#dropdownmenu)
  - [Select and SearchableSelect](#select-and-searchableselect)
  - [CustomerRelationshipSelect](#customerrelationshipselect)
  - [RuleBuilder](#rulebuilder)
  - [Others](#others)
- [Settings](#settings)
- [Modals and Pages](#modals-and-pages)
- [Key Files](#key-files)

<!-- toc:end -->

`@template/ui` components, pages and UI primitives shared by all three apps. Layout components (AppShell, Sidebar, Modal, drawers) are in [THEME_LAYOUT.md](THEME_LAYOUT.md); auth forms in [AUTH.md](AUTH.md). See [FRONTEND.md](../FRONTEND.md) for the index.

## Package Organization

**Location:** `packages/ui/src/`

All frontend code (components, hooks, store, pages, guards) lives in `@template/ui`. `@template/shared` holds isomorphic code only (logger, errors, bracket query, rules); the API client is `@template/sdk`.

Components are organized by **domain** (not technical type):

```
packages/ui/src/components/
├── auth/              # Login/SignUp/ForgotPassword/ResetPassword forms, AuthPageShell, AuthCard, NewPasswordFields, AuthNoticeCard
├── customerRelationships/ # CustomerRelationshipSelect
├── flows/             # FlowBanner (see FLOWS.md)
├── inquiries/         # InquirySourceControls, InquiryTargetControls
├── layout/            # AppShell, Sidebar, TenantContextSelector, Header, Breadcrumbs, Modal, drawers
├── organizations/     # CreateOrganizationModal
├── primitives/        # Base UI (Button, Input, Card, Table, Select, FormErrorAlert, …)
├── settings/          # Settings modals and cards
├── users/             # InviteUserModal
└── utility/           # ErrorBoundary, NotFound, Unauthorized, Toaster, SecretRevealModal, …
```

**Rule:** Put components where they're used, not by technical type.
- ✅ `packages/ui/src/components/settings/CreateTokenModal.tsx`
- ❌ `components/modals/CreateTokenModal.tsx`

Whole pages live in `packages/ui/src/pages/` and are mounted by thin app routes (`component: TokensPage`).

## Standard Conditional Props

Most primitives take `show`:

```typescript
show?: boolean | (() => boolean);   // false → the component renders null (default: true)
```

`Button` and `Input` also take `disabledText`. Setting it **disables** the element and replaces the button text / input placeholder with it. `DropdownMenuItem` takes `show`, `disabled` (boolean or function) and `disabledText`.

| Component | `show` | `disabledText` |
|-----------|--------|----------------|
| Button, Input | ✅ | ✅ |
| DropdownMenuItem | ✅ | ✅ (`disabled` may be a function) |
| Card, Table, Avatar, EmptyState | ✅ | — |

```typescript
<Button show={() => permissions.check('organization', org, 'manage')}>Edit Organization</Button>

<Button disabledText={canDelete ? undefined : 'Requires Owner'}>Delete Organization</Button>

<Card show={() => evaluate(displayRules, { user, context })}>…</Card>
```

Permission checks that feed these props: [PERMISSIONS.md](../PERMISSIONS.md#frontend-checks).

## UI Primitives

**Location:** `packages/ui/src/components/primitives/`

### Button

CVA variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`; sizes `sm`, `default`, `lg`, `icon`. Accepts all `<button>` props plus `show` and `disabledText`.

```typescript
<Button variant="destructive">Delete</Button>
<Button variant="outline" size="sm">Edit</Button>
```

### Input & Label

`Input` accepts `<input>` props plus `show` and `disabledText`. Variants: `PasswordInput` (show/hide toggle), `SlugInput` (`onChange(value)` with slug normalization).

```typescript
<div className="space-y-2">
  <Label htmlFor="email">Email Address</Label>
  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
</div>
```

### Card

**Components:** Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter

```typescript
<Card>
  <CardHeader>
    <CardTitle>Settings</CardTitle>
    <CardDescription>Manage your account settings</CardDescription>
  </CardHeader>
  <CardContent>{/* Content */}</CardContent>
  <CardFooter>
    <Button>Save Changes</Button>
  </CardFooter>
</Card>
```

### Table

```typescript
type Column<T> = {
  key: string;
  label: React.ReactNode;
  render?: (item: T) => React.ReactNode;   // default: item[key]
  skeleton?: React.ReactNode;              // the cell's skeleton: a badge, buttons, or SkeletonText at the column's width
};

type TableProps<T> = {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  empty?: { title?: string; description?: string; icon?: string; action?: { label; onClick } };
  show?: boolean | (() => boolean);
  pagination?: PaginationProps;
  infiniteScroll?: { onLoadMore; hasMore; isLoading; rootMargin? };
  maxHeight?: number;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  sectionId?: string;
  className?: string;
  isLoading?: boolean;          // header + skeleton items instead of data or the empty state
  renderItemRows?: (item: T) => React.ReactNode;  // an item drawn as several <tr>s, in its own <tbody>
  skeletonItemRows?: React.ReactNode;             // those rows while loading
};
```

Empty data renders an `EmptyState` (`empty.title` → `emptyMessage` → "Nothing here yet"). Pagination, infinite scroll and section hashes: [API_CLIENT.md](API_CLIENT.md#table-and-pagination).

### Avatar

Composed: `Avatar` (frame, `show`), `AvatarImage` (renders nothing when `src` is missing or fails to load), `AvatarFallback`.

```typescript
<Avatar className="h-8 w-8">
  <AvatarImage src={user.image ?? undefined} alt={user.name} />
  <AvatarFallback>{user.name.charAt(0).toUpperCase()}</AvatarFallback>
</Avatar>
```

### EmptyState

```typescript
<EmptyState
  icon="lucide:inbox"
  title="No organizations yet"
  description="Create your first organization to get started"
  action={{ label: 'Create Organization', onClick: () => setIsModalOpen(true) }}
/>
```

### Loading states

**Nothing changes shape when data lands.** A page renders its layout at once and passes each data component its query's `isLoading`; the component draws its skeleton at its loaded size. Pages never place skeletons. "Skeleton" is the one word for this ([NAMING.md](../NAMING.md#components)).

| Component | While `isLoading` |
|-----------|-------------------|
| `Table` | its real header and five skeleton items; a column's `skeleton` fills its cells (or `skeletonItemRows` fills each item); never the empty state |
| `List` | three `skeletonItem`s (default: a one-line row) in the bordered list; never `emptyMessage` |
| `CardContent` | its children as a skeleton; a body that cannot render without data passes no children and gets skeleton lines; the card's header stays |

**Rows have one height and columns one width.** `SkeletonText` is an empty inline block that the skeleton rules draw as one line, so it is exactly as tall as the text it stands for; in a table cell give it a rem width, since a percentage resolves against nothing in an auto-layout table cell. Every column declares its cell's skeleton once in `skeleton`: `SkeletonText` at the column's usual text width, or the badge or buttons it shows. The table draws it while loading and keeps it invisibly under every loaded cell (`SkeletonSized`), so a column is never narrower than its skeleton and a row whose buttons are hidden is as tall as one that shows them. `ActionButtonsSkeleton` is a row's small icon buttons (`count`); a text button's skeleton is the real button, icon included, so its width matches, and a cell whose buttons depend on the row shows the usual case (`InquirySourceControlsSkeleton`, `InquiryTargetControlsSkeleton`). An item that spans several rows passes `renderItemRows` and `skeletonItemRows` instead of cell renders. A list's rows are `ListRow` (`name`, `badges`, `secondary`, `actions`, `details`), the one row frame both `renderItem` and `skeletonItem` fill, as a `Table` row serves both: real values in one, `SkeletonText` and the real controls in the other. A table item drawn as several rows has one rows component the same way (`AdminAllInquiryRows`).

```typescript
const columns = [
  { key: 'name', label: 'Name', skeleton: <SkeletonText width="10rem" /> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge row={row} />, skeleton: <Badge tone="muted">pending</Badge> },
  { key: 'actions', label: '', render: (row) => <RowActions row={row} />, skeleton: <ActionButtonsSkeleton /> },
];
<Table columns={columns} data={query.data?.data ?? []} keyExtractor={(row) => row.id} isLoading={query.isLoading} />

<List
  items={projects}
  isLoading={projectsQuery.isLoading}
  skeletonItem={<ListRow name={<SkeletonText width="12rem" />} secondary={<SkeletonText width="16rem" />} actions={<OpenProjectButton />} />}
  renderItem={(project) => <ListRow key={project.id} name={project.name} secondary={project.description} actions={<OpenProjectButton onOpen={() => open(project)} />} />}
/>

<CardContent isLoading={!status}>{status && <TwoFactorDetails status={status} />}</CardContent>
<CardTitle {...skeletonAttributes(isCatalogLoading)}>{title}</CardTitle>
```

**The skeleton attribute.** `skeletonAttributes(isLoading)` goes on the element that holds the data; the element is the same loading or not, and while loading it gets `inert` and `data-skeleton`, which the rules in [THEME_LAYOUT.md § Skeleton rules](THEME_LAYOUT.md#skeleton-rules) draw. Nothing inside an inert element is read, so `Table`, `List` and `CardContent`, whenever they are given `isLoading`, keep a `SkeletonStatus` beside it: an sr-only `role="status"` region that stays mounted while the component shows (an empty result may replace it) and reads "Loading…" while loading, empty otherwise. Any other skeleton region renders one too.

Pass React Query's `isLoading`, not `isPending`: a disabled query with no data stays pending forever, so a component fed `isPending` would never stop pulsing. Children of a skeleton `CardContent` are still built, so they must not dereference data that is not there yet; guard them (`{status && …}`).

Icons: every `lucide:` and `simple-icons:` name the apps use is bundled by `bun run generate:frontend` (`packages/ui/src/lib/icons/bundledIconCollections.gen.ts`, registered in each app's `main.tsx`), so icons render in the first frame instead of after a fetch to the Iconify API.

### DropdownMenu

Ariakit menu: `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent` (`align: 'start' | 'end'`), `DropdownMenuItem` (`onClick`), `DropdownMenuLabel`, `DropdownMenuSeparator`.

```typescript
<DropdownMenu>
  <DropdownMenuTrigger>
    <Icon icon="lucide:more-vertical" />
  </DropdownMenuTrigger>
  <DropdownMenuContent align="end">
    <DropdownMenuItem onClick={handleEdit}>Edit</DropdownMenuItem>
    <DropdownMenuItem show={canDelete} onClick={handleDelete}>Delete</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

### Select and SearchableSelect

`Select` takes `options`, `value`, `onChange(value)`. `placeholder` shows a disabled first option while nothing is chosen.

`SearchableSelect` is a `Select` with a search box in its popover (Ariakit select + combobox). Same `options` / `value` / `onChange` contract as `Select`. Without `onSearch` it filters the given options by label in memory. With `onSearch` it skips local filtering and calls `onSearch(query)` debounced, so the caller can query the API and pass the results back as `options`. The selected label stays visible after the results change. From the first keystroke until the results arrive the popover shows `loadingText` instead of options, because Enter picks the first option and must never pick one from the previous search.

`statusText` is one line under the options, or in place of `emptyText` when there are none: how many more match than are shown, or why the list could not be loaded.

An option may carry an `icon` (text, such as an emoji, drawn before the label) and a `group`; options are listed under their group's heading, in the order the groups first appear. With `multiple`, `value` is an array and `onChange` receives the array.

```typescript
const [search, setSearch] = useState('');
const { data, isFetching } = useQuery({
  queryKey: adminContactReadManyQueryKey({ query: { search } }),
  queryFn: apiQuery(adminContactReadMany),
});

<SearchableSelect
  aria-label="Recipient"
  options={(data?.data ?? []).map((contact) => ({ value: contact.id, label: contact.valueKey ?? contact.id }))}
  value={contactId}
  onChange={setContactId}
  onSearch={setSearch}
  isLoading={isFetching}
  placeholder="Choose a person"
/>
```

### CustomerRelationshipSelect

`CustomerRelationshipSelect` (`components/customerRelationships`) finds an existing customer or provider of the current context (you, your organization or your space). Its value is the `CustomerRelationship` id, the id segments work with.

```tsx
<CustomerRelationshipSelect
  aria-label="Customer"
  side="customer"
  value={customerRelationshipId}
  onChange={setCustomerRelationshipId}
/>
```

- `side="customer"` lists who the context provides for (`/customers`); `side="provider"` lists whose customer it is (`/providers`). With `multiple`, `value` is an array.
- People, organizations and spaces are listed under their own headings. A person shows name and email, a space its own name and its organization's; all of them are searchable.
- One page of results is shown, with a line saying how many match in total. There is no paging: searching is how the rest are found.
- A selected value outside the list is read by id (`GET /customerRelationship/:id`, several in one batch) for its label, because [the lists do not search ids](../API_ROUTES.md#search--filtering). Until the list first answers, every selected value is read this way alongside it, so a saved value gets its label one round trip sooner. Nothing is read by id during a search.
- A selected value always stays in `value` until someone deselects it. One that was deleted or is not readable shows as "Unavailable customer"; one whose read failed for another reason shows as "Could not load customer". A refused read is an answer, so it is not sent again after a search or on returning to the window; a failed one is.
- Deleting a customer keeps its relationships, so `/customers` still returns them, without a customer. The select does not offer those.

### RuleBuilder

`RuleBuilder` (`components/rules`) renders a json-rules condition over `@inixiative/rules-builder`'s headless `useRuleBuilder`, and takes its options as props (`source`, `defaultValue`, `onChange`, `decoration`, labels…). It is a thin renderer: one component per node the library emits (`RuleGroup`, `RuleLeaf`, `RuleArray`, `RuleIf`, `RulePreset`), with field, operator and value controls read straight off the node. What is offered at each step and its wording come from the library: fields, operators, values, list operators, aggregates, which input each value takes (`value.input`), how typed text becomes a value (`parseText`), relative dates (`value.dateWindow`), and the labels of every choice (all/any, compare to, date references and units, sort direction; `CONTROL_LABELS`). To change any of them, pass label options to `useRuleBuilder` or change the library; never filter, relabel or re-derive them in the renderer. The renderer picks the component for each input, lays it out, and names it for screen readers.

```tsx
<RuleBuilder source={source} defaultValue={rule} onChange={setRule} />
```

### Others

`Badge` (`variant`, or `tone` for a tinted, rounded status badge with a dot; see below), `Breadcrumb`, `CopyButton` (`value`, `label?`), `Pagination`, `ThemeSelector` (see [THEME_LAYOUT.md](THEME_LAYOUT.md#themeselector)).

A status is always a `Badge` with a `tone`, never its own component or class string. Each tone tints with the theme token of its name (`muted` is `--muted-foreground`); `success`, `warning` and `destructive` take their text from that colour's `-4` shade (`--error-4` for `destructive`), the high-contrast end in both themes. A tone means the same thing everywhere:

| Tone | Means |
|------|-------|
| `primary` | live, on, or under way as normal (enabled, online, sent) |
| `success` | finished well (approved, succeeded) |
| `warning` | needs someone's attention, or not usable until a change finishes (changes requested, required, provisioning, restarting) |
| `destructive` | failed or refused (denied, failed) |
| `muted` | off, ended, or not started (draft, canceled, expired, disabled) |
| `tertiary`, `quaternary` | a category beside the states above (granted) |

A model's statuses map to tones in one private record beside its badge (`inquiryStatusTones` in `InquiryStatusBadge`); its column skeleton is a toned `Badge`, so heights match.

## Settings

Settings are nested routes, not tabs: `apps/{web,admin}/app/routes/_authenticated/settings/{profile,tokens,webhooks,integrations,authProviders,update,transfer}.tsx` (superadmin: profile, tokens, webhooks, integrations), each mounting a page from `@template/ui/pages`. `settings.tsx` redirects `/settings` to `/settings/profile`. The nav config's settings item decides which entries each context sees (Update / Transfer: spaces). Auth Providers is hidden until single sign-on ships ([AUTH-001](../../../tickets/AUTH-001-sso.md)): its nav item is an `alias`, so organization owners can still open the URL.

Pages adapt to the current context. `ProfilePage` switches on `tenant.context.type`:

```typescript
export const ProfilePage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;

  switch (context.type) {
    case 'organization':
      return <OrganizationProfilePage />;
    case 'space':
      return <SpaceProfilePage />;
    case 'user':
      return <UserProfilePage />;
  }
};
```

**Components** (`packages/ui/src/components/settings/`):

- `SettingTreeView` - Renders a resource's setting tree (`SETTING_TREES`, served by `/api/v1/setting/info`): labelled branches as headings, leaves as `SettingField`s, matching `provider:` kinds for integrations and project links, an optional `path` for one branch, batch Save of changed keys. `SettingsPage` is Settings → Settings (`/settings/settings`): the tree of wherever you are, plus your membership's. See `docs/claude/SETTINGS.md` § Setting trees
- `ProfileFormCard` - Name / slug card shared by the three profile pages. It holds the user's unsaved edits; without `onSave` it is read-only and shows no slug. `showThemeSelector` adds the theme picker
- `CreateTokenModal` - Token creation modal (API tokens are managed by `TokensPage`, which shows a new key once in `SecretRevealModal`)
- `CreateWebhookModal` - Webhook subscription creation (managed by `WebhooksPage`)
- `CreateIntegrationModal` - Connect flow for one provider, or a custom integration when `provider` is `null`; it is mounted only while its section is open. Integrations are managed by `IntegrationsPage`: one `Table` per owner section, with one item per provider in `packages/ui/src/lib/integrationProviders.ts` plus a Custom item (provider `null`), each drawn as rows (`renderItemRows`): the provider's row (status, Connect), then a row per integration it holds. Connected providers lead, then the rest. The provider catalog is known before the list loads, so the page draws its real provider rows at once and only the status is a skeleton until it does. Integrations are grouped from one list request per owner (`useOwnerIntegrations`, 1000 a page, every page loaded), never one request per provider: a fork's longer catalog would exceed the API rate limit; a provider's status comes from whether the owner holds an integration of it. The personal page shows your own account's integrations. An organization or space page shows only that tenant's: two tabs (`Tabs` primitive) when you are a member — the tenant's own and Yours in the tenant (your membership, `ownedByMyMembership`) — or just the tenant's own otherwise; never your personal ones (R-2026-11-29-01). Each connect opens through `useSectionOpen`, so `#connect-<provider>` (the page's own owner) and `#member-connect-<provider>` (which also selects the Yours tab) link straight to it (custom: `#add-custom`, `#member-add-custom`); a link opens nothing when that owner can't connect the provider. A fork passes `connectFlows` for its own connect UIs and `providerFitsOwner(provider, ownerModel)` to offer a provider only to the owners it fits; a finished connect flow rechecks the active flow with `invalidateUnfinishedActiveFlow` (`lib/flows/`), the same helper the `MutationCache` uses
- `AuthProviderModal` - Auth provider configuration modal (managed by `OrganizationAuthProvidersPage`)
- `SettingsLayout` - tabbed settings container; exported, not mounted by any app route

## Modals and Pages

- `CreateOrganizationModal` (`components/organizations/`) - `onClose`, `onSubmit(name, slug)`, `isSaving`. Derives the slug from the name until edited, then validates it with `useValidateUniqueness` (see [API_CLIENT.md](API_CLIENT.md#form-helpers)).
- `InviteUserModal` (`components/users/`) - `onClose`, `onSubmit(email, role)`, `isSaving`, optional `title` and `roles`.
- `SecretRevealModal` (`components/utility/`) - shows a secret once with a copy button.

**Pages** (`packages/ui/src/pages/`): `LoginPage`, `SignUpPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `TwoFactorPage`, `AuthCallbackPage`, `HomePage`, `OrganizationsPage`, `OrganizationUsersPage`, `OrganizationSpacesPage`, `OrganizationProfilePage`, `SpaceProfilePage`, `UserProfilePage`, `ProfilePage`, `TokensPage`, `WebhooksPage`, `IntegrationsPage`, `OrganizationAuthProvidersPage`, `SegmentsPage`, inquiry pages (`InquiriesPage`, `AdminInquiriesPage`, `SpaceTransferInquiryPage`, `SpaceUpdateInquiryPage`, invitation / application / transfer list pages).

A page that offers an inquiry action gates it with `useCanActOnInquiry`, or, when it checks per option (the invite form's roles), with `canActOnRecordIfPresent` on the record `inquiryRecordForPermissionCheck` builds (`packages/ui/src/lib/inquiries/inquiryRecordForPermissionCheck.ts`). Never hand-roll the inquiry record: `db:Inquiry` gates on `sourceModel` and `targetModel`, and a record without them shows the action to superadmins only. See `docs/claude/INQUIRIES.md#usecanactoninquiry`.

List pages share one shape: a `Page` with a create action, a `Table`, and `useOptimisticMutation` for create / delete:

```typescript
export const OrganizationsPage = () => {
  const permissions = useAppStore((state) => state.permissions);
  const { data } = useQuery({
    queryKey: meReadManyOrganizationsQueryKey(),
    queryFn: apiQuery((opts: Parameters<typeof meReadManyOrganizations>[0]) => meReadManyOrganizations(opts)),
  });

  const deleteMutation = useOptimisticMutation({
    mutationFn: apiMutation((opts: Parameters<typeof organizationDelete>[0]) => organizationDelete(opts)),
    targets: [createOptimisticListTarget({ queryKey: meReadManyOrganizationsQueryKey(), operation: 'delete' })],
  });
  // <Page title actions={<Button>Create</Button>}><Table … /></Page>
};
```

**Utility** (`components/utility/`): `ErrorBoundary`, `NotFound`, `RootNotFound`, `Unauthorized`, `ComingSoon`, `CopyPageLinkButton`, `Toaster`.

## Key Files

- `packages/ui/src/components/primitives/` — base UI
- `packages/ui/src/components/{settings,organizations,users,utility}/`
- `packages/ui/src/pages/`
