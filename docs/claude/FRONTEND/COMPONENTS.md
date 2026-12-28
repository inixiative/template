# Frontend Components

<!-- toc:start -->

## Contents

- [Package Organization](#package-organization)
- [Component roles](#component-roles)
- [Standard Conditional Props](#standard-conditional-props)
- [UI Primitives](#ui-primitives)
  - [Button](#button)
  - [Confirmations](#confirmations)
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
├── confirmation/      # Confirmation, ConfirmationModal
├── customerRelationships/ # CustomerRelationshipSelect
├── flows/             # FlowBanner (see FLOWS.md)
├── inquiries/         # InquirySourceControls, InquiryTargetControls
├── integrations/      # IntegrationOwnerSection and its cards, rows and connect flow
├── layout/            # AppShell, Sidebar, TenantContextSelector, TenantOwnerTabs, Header, Breadcrumbs, Modal, drawers
├── organizations/     # CreateOrganizationModal
├── primitives/        # Base UI (Button, Input, Card, Table, Select, FormErrorAlert, …)
├── projects/          # Project cards, CreateProjectModal, ProjectIntegrationsSection, IntegrationProjectsSetup
├── settings/          # Settings modals and cards
├── users/             # InviteUserModal
└── utility/           # Skeleton, ErrorBoundary, NotFound, Unauthorized, Toaster, SecretRevealModal, …
```

**Rule:** Put components where they're used, not by technical type.
- ✅ `packages/ui/src/components/settings/CreateTokenModal.tsx`
- ❌ `components/modals/CreateTokenModal.tsx`

**Size:** a page or component file is 300 lines at most, and Biome fails the check above that. `IntegrationsPage` shows the split: the page holds the title and tabs, `IntegrationOwnerSection` one owner's integrations, and under it `ConnectedIntegrations`, `AvailableIntegrations` and `ConnectIntegration` each hold one thing the reader sees.

Whole pages live in `packages/ui/src/pages/` and are mounted by thin app routes (`component: TokensPage`).

## Component roles

Every component has exactly one of three roles, in the `@kind` line of its `@atlas` header (`@kind component, componentSection`):

| Role | What it is | Examples |
|------|------------|----------|
| `componentPrimitive` | A building block. Its caller passes in what it shows, and it names no model, permission or signed-in person. It may use the UI package's own plumbing: confirmations, toasts, the active flow's next step, error guidance | `Button`, `Table`, `Modal`, `Page`, `Skeleton`, `RuleBuilder` |
| `componentSection` | A part of a page that knows this app: a model, a feature, a permission, who is signed in, the app's name or its stored theme | `ProjectDetailsCard`, `LoginForm`, `CreateTokenModal`, `ThemeSelector` |
| `componentShell` | The frame around the pages, drawn by a root or layout route, and what stands in for a page that cannot be shown (not found, access denied) | `AppShell`, `Sidebar`, `UserMenu`, `Toaster`, `ErrorBoundary`, `Unauthorized` |

Ask in this order: is it drawn around the pages, or in place of one? Then it is the shell. Does it know anything about this app? Then it is a section. Otherwise it is a primitive. The name and the look don't decide: a bare `Card` is a primitive, and a card that shows a project is a section. A page is not a component: a file in `pages/` or a route file is `@kind page` alone.

The role says how far a change reaches and what the component may rely on. A change to a primitive can show on every page, a section's change stays in its part of a page, and the shell must keep working when a page fails. To list them: `bunx atlas query --kind componentPrimitive`.

`components-have-one-role.sh` fails a component with no role or two, and a page that is anything besides `page`.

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

CVA variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`; sizes `sm`, `default`, `lg`, `icon`. Accepts all `<button>` props plus `show`, `disabledText` and `confirmation` (see [Confirmations](#confirmations)).

```typescript
<Button variant="destructive">Delete</Button>
<Button variant="outline" size="sm">Edit</Button>
```

### Confirmations

**Location:** `packages/ui/src/components/confirmation/`

An action that is hard to undo asks first. Give its `Button` a `Confirmation`: the click opens it, and `onClick` runs only after a yes.

```typescript
<Button
  onClick={() => deleteMutation.mutate({ path: { id: organization.id } })}
  confirmation={
    <Confirmation
      title={`Delete ${organization.name}?`}
      description="Everyone in it loses access, and its spaces and projects are deleted with it."
      confirmLabel="Delete organization"
      variant="destructive"
      phrase={organization.name}
    />
  }
>
  Delete
</Button>
```

- **`phrase`** is text the person must type before they can say yes. Leave it out and there is nothing to type. Save it for the few things that would hurt most, like deleting an organization.
- **Forms:** put the confirmation on the submit button. Pressing Enter in a field clicks that button, so it asks too. The fields are checked first, then the confirmation opens, then the form submits.
- **Anything else**, such as a menu item: `const { confirm } = useConfirmation();` then `if (await confirm(<Confirmation … />)) …`.
- **Say what happens**, not "Are you sure?": the title names the thing, the description says what stops working or goes with it, and `confirmLabel` names the action.
- Focus starts on the phrase, or on Cancel when there is none. Escape, Cancel and the close button mean no; a click outside does nothing, so a double-click on Delete doesn't close the confirmation it just opened. A confirmation goes away with the page that asked, and counts as no.
- **Another kind of confirmation** is another component: `confirmation` takes any element. It answers with `ui.answerConfirmation(true)` or `(false)` from the store. A dialog that collects information is a form in a `Modal`, not a confirmation.
- The open confirmation lives in the store (`ui.pendingConfirmation`, see [ZUSTAND.md](../ZUSTAND.md#5-uislice)). `ConfirmationModal`, mounted once in each app's `__root.tsx`, shows it. In a test, `withPage` mounts it and `answerConfirmation('Delete token')` (`packages/ui/src/test/answerConfirmation.ts`) answers.

### Input & Label

Use a visible label and a stable control ID. Include the IDs of the visible help, error and disabled explanation in `aria-describedby`. Set `aria-invalid` while a field has an error. In `SettingField`, the same attributes reach the text input, native select, searchable trigger or checkbox group. Reset removes the old error reference.

`Checkbox` renders a native checkbox. Children give it a clickable label. With an external label, pass its matching ID. If the input is visually hidden, show focus on the label, as the settings pills do. The password reveal button stays in the tab order while the input is enabled.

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

When clicking a row opens a record, make its name a focusable button or link that calls the same action. Stop propagation from the control so the row opens once. Keep independent actions such as Delete and sortable headers separate. See `OrganizationsPage` and `OrganizationSpacesPage`.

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

**Whatever reads data goes in a `Skeleton`** (`components/utility/Skeleton.tsx`). It takes a query, reads it, and draws its children from the data; loading, failure and crashes are its job, never the page's. A CI rule, `pages-read-through-skeleton`, fails a page or component that calls a query hook itself.

```typescript
<Skeleton query={tokensQuery} errorMessage="Tokens could not be loaded.">
  {(tokens) => <Table columns={columns} data={tokens?.data} keyExtractor={(token) => token.id} />}
</Skeleton>
```

| The read | What shows |
|----------|------------|
| is loading, or waits for a push or for the network | the children, drawn with `undefined`: everything in the wrapper is blank and out of reach |
| failed, with nothing loaded yet | an `ErrorCard` with "Try again", in the space the skeleton took; `errorMessage` is its title and the server's reason goes below. "Try again" brings the skeleton back, and the card clears by itself when the data arrives |
| is refreshing, or a refresh failed | the loaded content stays; a failure shows a toast |
| loaded, and the children crash | the same `ErrorCard`, in the same space |

- **What can always render stays outside.** Titles, buttons, search fields and unsaved text go around the `Skeleton`, not in it, so they work while the data loads and survive a failure: `Card` and `CardHeader` outside, `Skeleton` inside `CardContent`; a select's search box outside, `Skeleton` around its options ([`wrapList`](#select-and-searchableselect)). The exception is a section that cannot exist without its record, such as a project's settings; it goes in whole, and its card headers stay readable.
- **`undefined` means loading, `[]` means empty.** Pass the data on as it comes (`data={tokens?.data}`). `?? []` tells `Table` and `List` that there are no rows, so they draw the wrong shape.
- **One `Skeleton` per part of the page.** Two parts that need the same read each take their own: they share one request, and recover together.
- **Nest `Skeleton`s when one part of the page needs several reads.** That part stays a skeleton until all of them land, and every read starts at once. If an inner read fails first, its "Try again" works once the outer one has landed.
- **Never hand it a disabled read on its own.** It would be a skeleton forever. The one allowed case is a nested read held back until the outer `Skeleton` has loaded, as the settings card does.
- **Text that must stay readable while it loads** goes in a `label`, `th`, `dt`, `legend` or `CardHeader`, as the provider names on `IntegrationsPage` do in a `dt`. Everything else in a skeleton is blank.
- **`useLoadedData(query)`** gives a title or badge outside the wrapper what the `Skeleton` on the same page loaded. It never fetches.
- **A hook may call `useQuery`** when its caller carries on without the data: the login form without sign-in providers, a dialog without its slug check.
- **Saving is not its job.** While a save runs the reader keeps seeing what they typed, so the button that saves shows it.

**The error says what to do.** `describeGuidance` (`lib/describeGuidance.ts`) puts the API's `guidance` ([ERRORS.md](../ERRORS.md)) into words, and both `ErrorCard` and the error toast use it: a sign-in that ended gets a "Login" button, a missing permission says to contact an administrator, and a step that needs two-factor gets "Verify 2FA". `ErrorCard` sizes itself to the space it is given: below 28rem, as in a select's popover, it has a smaller title and its buttons go under the text.

**Nothing changes shape when data lands.** A page draws a skeleton itself only where a section cannot render without its data: `CardContentSkeleton` for the body of a card, `CardSkeleton` for a whole one. "Skeleton" is the one word for this ([NAMING.md](../NAMING.md#components)).

| Component | Given `undefined` |
|-----------|-------------------|
| `Table` | its real header and five skeleton items; a column's `skeleton` fills its cells (or `skeletonItemRows` fills each item); never the empty state |
| `List` | three `skeletonItem`s (default: a one-line row) in the bordered list; never `emptyMessage` |

**Rows have one height and columns one width.** `SkeletonText` is a bar one line tall, so it is exactly as tall as the text it stands for; in a table cell give it a rem width, since a percentage resolves against nothing in an auto-layout table cell. Every column declares its cell's skeleton once in `skeleton`: `SkeletonText` at the column's usual text width, or the badge or buttons it shows. The table draws it while loading and keeps it invisibly under every loaded cell (`SkeletonSized`), so a column is never narrower than its skeleton and a row whose buttons are hidden is as tall as one that shows them. `ActionButtonsSkeleton` is a row's small icon buttons (`count`); a text button's skeleton is the real button, icon included, so its width matches, and a cell whose buttons depend on the row shows the usual case (`InquirySourceControlsSkeleton`, `InquiryTargetControlsSkeleton`). An item that spans several rows passes `renderItemRows` and `skeletonItemRows` instead of cell renders. A list's rows are `ListRow` (`name`, `badges`, `secondary`, `actions`, `details`), the one row frame both `renderItem` and `skeletonItem` fill, as a `Table` row serves both: real values in one, `SkeletonText` and the real controls in the other. A table item drawn as several rows has one rows component the same way (`AdminAllInquiryRows`).

```typescript
const columns = [
  { key: 'name', label: 'Name', skeleton: <SkeletonText width="10rem" /> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge row={row} />, skeleton: <Badge tone="muted">pending</Badge> },
  { key: 'actions', label: '', render: (row) => <RowActions row={row} />, skeleton: <ActionButtonsSkeleton /> },
];
<Table columns={columns} data={rows} keyExtractor={(row) => row.id} />

<List
  items={projects}
  skeletonItem={<ListRow name={<SkeletonText width="12rem" />} secondary={<SkeletonText width="16rem" />} actions={<OpenProjectButton />} />}
  renderItem={(project) => <ListRow key={project.id} name={project.name} secondary={project.description} actions={<OpenProjectButton onOpen={() => open(project)} />} />}
/>
```

**How it is drawn.** `Skeleton` puts `inert` and `data-skeleton` on its own wrapper, and the rules in [THEME_LAYOUT.md § Skeleton rules](THEME_LAYOUT.md#skeleton-rules) blank what is inside; the wrapper and its content are the same elements loading or loaded. Nothing inside an inert element is read aloud, so `Skeleton` keeps an sr-only `role="status"` beside it that reads "Loading…" while loading and is empty otherwise.

The children are built while loading, so they must not dereference data that is not there yet.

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

`SearchableSelect` is a `Select` with a search box in its popover (Ariakit select + combobox). Same `options` / `value` / `onChange` contract as `Select`. Without `onSearch` it filters the given options by label in memory. With `onSearch` it skips local filtering and calls `onSearch(query)` debounced, so the caller can query the API and pass the results back as `options`. The selected label stays visible after the results change.

`options` is `undefined` while they load, and the list draws skeleton rows. It does the same from the first keystroke until that search is requested: typing highlights the first option for Enter, which must never be one from the previous search. Enter does nothing while no option is highlighted. Clearing the search, or closing the popover, asks for the unsearched list at once.

`wrapList` receives the list, without the search box, and returns it wrapped: put the `Skeleton` that reads the options there. The read starts when the popover opens.

`selectedOptions` names selected values, such as a saved one before the popover has been opened. With `multiple`, those that `options` does not hold are listed above it, outside `wrapList`, so they can be deselected while it loads or after it fails.

`statusText` is one line under the options, or in place of `emptyText` when there are none, such as how many more match than are shown.

An option may carry an `icon` (text, such as an emoji, drawn before the label) and a `group`; options are listed under their group's heading, in the order the groups first appear. With `multiple`, `value` is an array and `onChange` receives the array.

```typescript
const [search, setSearch] = useState('');
const contactsQuery = {
  queryKey: adminContactReadManyQueryKey({ query: { search } }),
  queryFn: apiQuery(adminContactReadMany<true>),
};
const contacts = useLoadedData(contactsQuery);

<SearchableSelect
  aria-label="Recipient"
  options={contacts?.data.map(({ id, valueKey }) => ({ value: id, label: valueKey ?? id }))}
  value={contactId}
  onChange={setContactId}
  onSearch={setSearch}
  wrapList={(list) => (
    <Skeleton query={contactsQuery} errorMessage="Contacts could not be loaded.">
      {() => list}
    </Skeleton>
  )}
  placeholder="Choose a person"
/>
```

### CustomerRelationshipSelect

`CustomerRelationshipSelect` (`components/customerRelationships`) finds an existing customer or provider of the current context (you, your organization or your space). Its value is the `CustomerRelationship` id, the id segments work with.

```tsx
<CustomerRelationshipSelect
  aria-label="Customer"
  party="customer"
  value={customerRelationshipId}
  onChange={setCustomerRelationshipId}
/>
```

- `party="customer"` lists who the context provides for (`/customers`); `party="provider"` lists whose customer it is (`/providers`). With `multiple`, `value` is an array.
- People, organizations and spaces are listed under their own headings. A person shows name and email, a space its own name and its organization's; all of them are searchable.
- The list is read when the select is opened, in a `Skeleton` that leaves the search box outside. One page of results is shown, with a line saying how many match in total. There is no paging: searching is how the rest are found.
- A selected value outside the list is read by id (`GET /customerRelationship/:id`, several in one batch) for its label, because [the lists do not search ids](../API_ROUTES.md#search--filtering). Until the list has been read, every selected value is read this way, so a saved value has its label before anyone opens the select. With `multiple` these are listed first, above the results. Nothing is read by id, or listed there, during a search.
- A selected value always stays in `value` until someone deselects it. One that was deleted or is not readable shows as "Unavailable customer"; one whose read failed for another reason shows as "Could not load customer". A refused read is an answer, so it is not sent again; a failed one is.
- Deleting a customer keeps its relationships, so `/customers` still returns them, without a customer. The select does not offer those.

### RuleBuilder

`RuleBuilder` (`components/rules`) renders a json-rules condition over `@inixiative/rules-builder`'s headless `useRuleBuilder`, and takes its options as props (`source`, `defaultValue`, `onChange`, `decoration`, labels…). It is a thin renderer: one component per node the library emits (`RuleGroup`, `RuleLeaf`, `RuleArray`, `RuleIf`, `RulePreset`), with field, operator and value controls read straight off the node. What is offered at each step and its wording come from the library: fields, operators, values, list operators, aggregates, which input each value takes (`value.input`), how typed text becomes a value (`parseText`), relative dates (`value.dateWindow`), and the labels of every choice (all/any, compare to, date references and units, sort direction; `CONTROL_LABELS`). To change any of them, pass label options to `useRuleBuilder` or change the library; never filter, relabel or re-derive them in the renderer. The renderer picks the component for each input, lays it out, and names it for screen readers. Labels are written by hand only where schema/join names are unclear: `labels.models` for models and join relations wherever they show (`User`, `TagAttachment`, `SegmentMember.segment`), and `labels.paths` for anchor-rooted slots (`sender`, `recipient`). Plain column names show as they are. A route that serves an editor sends `source`, `sourceValues` and `decoration` together (`lensResponseSchema`): the [segment lens](../SEGMENTS.md#api) and the [email lens](../COMMUNICATIONS.md#the-email-lens).

```tsx
<RuleBuilder source={source} defaultValue={rule} onChange={setRule} />
```

### Others

`Badge` (`variant`, or `tone` for a tinted, rounded status badge with a dot; see below), `Breadcrumb`, `CopyButton` (`value`, `label?`), `Pagination`.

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
- `ProfileFormCard` - Name / slug card shared by the three profile pages. It holds the user's unsaved edits; without `onSave` it is read-only and shows no slug. `UserProfilePage` puts `AppearanceCard`, the theme picker, below it
- `AppearanceCard` - The card around `ThemeSelector`, the light / dark / system picker (see [THEME_LAYOUT.md](THEME_LAYOUT.md#themeselector))
- `CreateTokenModal` - Token creation modal (API tokens are managed by `TokensPage`, which shows a new key once in `SecretRevealModal`)
- `CreateWebhookModal` - Webhook subscription creation (managed by `WebhooksPage`)
- `CreateIntegrationModal` - Connect flow for one provider, or a custom integration when `provider` is `null`; it is mounted only while its section is open. Integrations are managed by `IntegrationsPage`: per owner section, a card of connected providers, each with the integrations it holds, and a card of available ones with a search field. Both list the providers in `packages/ui/src/lib/integrationProviders.ts` plus a Custom one (provider `null`). The provider catalog is known before the list loads, so the page draws its real provider names at once and only their status and buttons are a skeleton until it does. Integrations are grouped from one list request per owner (`ownerIntegrationsQueryOptions`, 1000 a page, every page loaded), never one request per provider: a fork's longer catalog would exceed the API rate limit; a provider's status comes from whether the owner holds an integration of it. The personal page shows your own account's integrations. An organization or space page shows only that tenant's: two tabs (`TenantOwnerTabs`, which `ProjectsPage` uses too) when you are a member — the tenant's own and Yours in the tenant (your membership, `ownerModel`: `OrganizationUser` / `SpaceUser`) — or just the tenant's own otherwise; never your personal ones (R-2026-11-29-01). Each connect opens through `useSectionOpen`, so `#connect-<provider>` (the page's own owner) and `#member-connect-<provider>` (which also selects the Yours tab) link straight to it (custom: `#add-custom`, `#member-add-custom`); a link opens nothing when that owner can't connect the provider. A fork passes `connectFlows` for its own connect UIs and `providerFitsOwner(provider, ownerModel)` to offer a provider only to the owners it fits; a finished connect flow rechecks the active flow with `invalidateUnfinishedActiveFlow` (`lib/flows/`), the same helper the `MutationCache` uses
- `AuthProviderModal` - Auth provider configuration modal (managed by `OrganizationAuthProvidersPage`)
- `SettingsLayout` - tabbed settings container; exported, not mounted by any app route

## Modals and Pages

- `CreateOrganizationModal` (`components/organizations/`) - `onClose`, `onSubmit(name, slug)`, `isSaving`. Derives the slug from the name until edited, then validates it with `useValidateUniqueness` (see [API_CLIENT.md](API_CLIENT.md#form-helpers)).
- `InviteUserModal` (`components/users/`) - `onClose`, `onSubmit(email, role)`, `isSaving`, optional `title` and `roles`.
- `SecretRevealModal` (`components/utility/`) - shows a secret once with a copy button.

**Pages** (`packages/ui/src/pages/`): `LoginPage`, `SignUpPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `TwoFactorPage`, `AuthCallbackPage`, `HomePage`, `OrganizationsPage`, `OrganizationUsersPage`, `OrganizationSpacesPage`, `OrganizationProfilePage`, `SpaceProfilePage`, `UserProfilePage`, `ProfilePage`, `TokensPage`, `WebhooksPage`, `IntegrationsPage`, `OrganizationAuthProvidersPage`, `SegmentsPage`, inquiry pages (`InquiriesPage`, `AdminInquiriesPage`, `SpaceTransferInquiryPage`, `SpaceUpdateInquiryPage`, invitation / application / transfer list pages).

A page that offers an inquiry action gates it with `useCanActOnInquiry`, or, when it checks per option (the invite form's roles), with `canActOnRecordIfPresent` on the record `inquiryRecordForPermissionCheck` builds (`packages/ui/src/lib/inquiries/inquiryRecordForPermissionCheck.ts`). Never hand-roll the inquiry record: `db:Inquiry` gates on `sourceModel` and `targetModel`, and a record without them shows the action to superadmins only. See `docs/claude/INQUIRIES.md#usecanactoninquiry`.

List pages share one shape: a `Page` with a create action, a `Table` in a `Skeleton`, and `useOptimisticMutation` for create / delete:

```typescript
const organizationsQuery = queryOptions({
  queryKey: meReadManyOrganizationsQueryKey(),
  queryFn: apiQuery((opts: Parameters<typeof meReadManyOrganizations>[0]) => meReadManyOrganizations(opts)),
});

export const OrganizationsPage = () => {
  const deleteMutation = useOptimisticMutation({
    mutationFn: apiMutation((opts: Parameters<typeof organizationDelete>[0]) => organizationDelete(opts)),
    targets: [createOptimisticListTarget({ queryKey: organizationsQuery.queryKey, operation: 'delete' })],
  });
  // <Page title actions={<Button>Create</Button>}><Skeleton query={organizationsQuery}>{(organizations) => <Table … />}</Skeleton></Page>
};
```

**Utility** (`components/utility/`): `Skeleton` ([Loading states](#loading-states)), `ErrorCard`, `ErrorBoundary` (an app layout's last resort; it clears when the URL changes), `NotFound`, `RootNotFound`, `Unauthorized`, `ComingSoon`, `CopyPageLinkButton`, `Toaster`.

## Key Files

- `packages/ui/src/components/primitives/` — base UI
- `packages/ui/src/components/{settings,organizations,users,utility}/`
- `packages/ui/src/pages/`
