# Communications

<!-- toc:start -->

## Contents

- [Overview](#overview)
- [Email](#email)
  - [Implementation Status](#implementation-status)
  - [Package Structure](#package-structure)
  - [Email Clients](#email-clients)
  - [Database Models](#database-models)
    - [EmailTemplate](#emailtemplate)
    - [EmailComponent](#emailcomponent)
    - [CommunicationLog](#communicationlog)
    - [Enums](#enums)
  - [Component System](#component-system)
    - [Syntax](#syntax)
    - [Extraction (decompose)](#extraction-decompose)
  - [Variable Interpolation](#variable-interpolation)
  - [The email lens](#the-email-lens)
  - [Cascade Resolution](#cascade-resolution)
  - [Render Pipeline](#render-pipeline)
    - [Compose](#compose)
    - [Interpolate (per recipient)](#interpolate-per-recipient)
  - [Save Pipeline](#save-pipeline)
  - [MJML Validation](#mjml-validation)
  - [Send Pipeline](#send-pipeline)
    - [Registry (`packages/email/src/registry/emailTemplateRegistry.ts`)](#registry-packagesemailsrcregistryemailtemplateregistryts)
    - [Sender (`packages/email/src/registry/sender.ts`)](#sender-packagesemailsrcregistrysenderts)
    - [Planner (`planEmailDeliveries`)](#planner-planemaildeliveries)
    - [Deliver (`deliverEmail`) — per recipient](#deliver-deliveremail--per-recipient)
    - [Render issues — behaviour lives in the registry entry](#render-issues--behaviour-lives-in-the-registry-entry)
  - [Template Versioning & Recompose](#template-versioning--recompose)
  - [Rule References (the rows a rule names)](#rule-references-the-rows-a-rule-names)
- [Delivery Gate and Outcome Logging (`apps/api/src/lib/messaging`)](#delivery-gate-and-outcome-logging-appsapisrclibmessaging)
- [Notifications](#notifications)
  - [Planned: Novu](#planned-novu)
- [SMS](#sms)
- [Webhooks](#webhooks)
- [Communication Preferences](#communication-preferences)
  - [Tickets](#tickets)

<!-- toc:end -->


---

## Overview

Communication channels:
- Email (transactional, marketing) - **partially implemented**
- In-app notifications (future)
- Webhooks (existing)

---

## Email

Located in `packages/email` (`@template/email`).

### Implementation Status

| Component | Status | Notes |
|-----------|--------|-------|
| Email clients | Done | Resend + Console |
| MJML validation | Done | Syntax checking |
| Component extraction | Done | `parseBlocks` + `decompose` |
| Variable interpolation | Done | sender/recipient/data + conditionals |
| Cascade resolution | Done | Two chains: user (SpaceUser→OrgUser→User→default) + org (Space→Org→default) |
| Save pipeline | Done | Template + component persistence |
| Compose pipeline | Done | Fetch + expand components |
| Conditional rules | Done | `{{#if rule={...}}}` with json-rules |
| Render issues | Done | Save checks the lens. Rendering records typed issues. The registry defaults to `platform` and also supports `fail` and `degrade`. An optional `substitute` selects another template |
| **Sending jobs** | Done | `planEmailDeliveries` BullMQ job (resolve → verify → compose → interpolate → render → send) |
| Seeded system emails | Done | `email-verification`, `password-reset`, `account-setup`, `inquiry-invite-organization-user`, `welcome`, sharing the `system-styles` / `system-header` / `system-footer` components (`packages/db/prisma/seeds/email*.seed.ts`); `system-styles` holds the shared `mj-attributes` and `mj-class` styles (card, heading, note, fallback-link, and the header and footer's header-section, platform-name, footer-section, fine-print), so an app re-brands every email by editing `system-styles` alone |
| **Authoring layer** | Planned | Narrowed-lens rule builder + field selector (COMM-001 / INFRA-002 / INFRA-017) |
| **Data hydration** | TODO | Pipe `{sender,recipient,data}` in; the lens is its schema |
| **Preference management** | TODO | Unsubscribe, categories |

### Package Structure

```
packages/email/src/
├── client/               # Email providers (adapter): resend.ts, console.ts, types.ts
│   └── verification/     # Address verification (bouncer, noop)
├── errors/               # EmailRenderError, MjmlValidationError, DivergentDuplicateSlugError, ...
├── preflight/            # runPreflight + checks (alt text, preview text, unsubscribe link, ...)
├── render/               # Template pipeline
│   ├── parseBlocks.ts    # MJML → text/component/slot node tree
│   ├── decompose.ts      # Component extraction: strip inline bodies, collect refs + component writes
│   ├── compose.ts        # composeTemplate/composeComponent
│   ├── expandComponentTags.ts         # Recursive component expansion
│   ├── interpolate.ts    # Variable substitution + conditionals
│   ├── evaluateConditions.ts  # {{#if rule=...}} evaluation
│   ├── evaluateTemplate/ # Token, branch and each evaluation used by interpolate
│   ├── fetchEmailRowsAtOwner.ts # Single-tier ownership fetch
│   ├── fetchComponentsThroughOwnerCascade.ts  # Cascade lookup across ownership tiers
│   ├── fetchTemplateThroughOwnerCascade.ts # fetchTemplateThroughOwnerCascade/fetchComponentThroughOwnerCascade entrypoints
│   ├── save.ts           # saveEmailTemplate coordinator
│   ├── saveComponents.ts # Component persistence
│   ├── upsertEmailTemplateRowAtOwnerScope.ts   # Template persistence
│   └── types.ts          # OwnerScope, EmailModel
├── rules/                # emailLens + rule scoping/reference helpers
└── validations/          # validateMjml, validateNoCycle, validateConditions, validateTokens
```

---

### Email Clients

Two client implementations:

```typescript
import { createResendClient, createConsoleClient } from '@template/email/client';

// Production - sends via Resend API
const client = createResendClient(process.env.RESEND_API_KEY);

// Development - logs to console
const client = createConsoleClient();

// Send email
await client.send({
  to: 'user@example.com',
  from: 'noreply@example.com',
  subject: 'Welcome!',
  html: '<html>...</html>',
});
```

**SendEmailOptions:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `to` | `string \| string[]` | Yes | Recipient(s) |
| `from` | `string` | Yes | Sender address |
| `subject` | `string` | Yes | Email subject |
| `html` | `string` | Yes | HTML content |
| `replyTo` | `string` | No | Reply-to address |
| `tags` | `string[]` | No | Tracking tags |
| `metadata` | `Record<string, string>` | No | Custom metadata |

---

### Database Models

#### EmailTemplate

MJML templates with ownership and componentSlugs.

```prisma
model EmailTemplate {
  id               String
  name             String              // "OTP Verification"
  slug             String              // "otp"
  locale           String              // "en"
  kind             CommunicationKind   // system|platform|activity|marketing
  subject          String              // "Your code: {{data.code}}"
  mjml             String              // Full MJML with component refs
  componentSlugs    String[]            // Pre-computed slugs

  // Ownership (false polymorphism)
  ownerModel       EmailOwnerModel     // see Enums: platform, tenant and user tiers
  organizationId   String?
  spaceId          String?
  userId           String?
  inheritToSpaces  Boolean             // Allow Space to use Org template
}
```

#### EmailComponent

Reusable MJML blocks (headers, footers, buttons).

```prisma
model EmailComponent {
  id               String
  slug             String              // "default-header"
  mjml             String              // MJML fragment
  locale           String
  componentSlugs    String[]            // Nested component slugs

  // Same ownership pattern as EmailTemplate
  ownerModel       EmailOwnerModel
  organizationId   String?
  spaceId          String?
  userId           String?
  inheritToSpaces  Boolean
}
```

#### CommunicationLog

Per-recipient delivery ledger — one row per recipient per send (grouped by `sendKey`) — and the
deduplicated send intent (`idempotencyKey @unique`). It stores the evaluated MJML, render variables
(including the hydrated recipient projection), render issues, and template/component audit references.
It does not store the final provider HTML. Sender is false-polymorphic; `kind`/`emailTemplateId`
are filled when delivery resolves the template.

```prisma
model CommunicationLog {
  id                   String
  sendKey              String                // groups a send's recipients (= planner job id)
  channel              CommunicationChannel  // email|sms|push|inApp
  kind                 CommunicationKind?    // filled at deliver
  status               CommunicationStatus   // queued→sending→sent | failed | suppressed | undeliverable
  emailTemplateId      String?               // resolved template (onDelete: SetNull)

  senderModel           CommunicationLogSenderModel            // false polymorphism (platform/admin carry no FK)
  senderUserId         String?
  senderOrganizationId String?
  senderSpaceId        String?

  recipientUserId      String?
  recipientContactId   String?
  address              String

  idempotencyKey       String                // @unique — the fence
  providerMessageId    String?
  error                String?
  reasonCode           CommunicationReasonCode?  // why a failed row failed — see Deliver
  sentAt               DateTime?
}
```

#### Enums

```prisma
enum CommunicationKind {
  system        // OTP, password reset, security — always delivered, un-mute-able
  platform      // product news, announcements — opt-out
  activity      // something happened involving you — opt-out
  marketing     // promo — opt-in only
}

enum CommunicationChannel { email  sms  push  inApp }

enum CommunicationStatus {
  queued  sending  sent  failed  suppressed  undeliverable
}

enum EmailOwnerModel {
  default           // Base templates - read: all, write: super admin
  admin             // Platform internal - super admin only
  Organization      // Tenant-branded - org admins
  Space             // Space-specific overrides
  User              // User chain floor - a user's personal template/component
  OrganizationUser  // User-owned within an org
  SpaceUser         // User-owned within a space
}

```

---

### Component System

#### Syntax

```mjml
{{#component:header}}
  <mj-section>
    {{#component:logo}}
      <mj-image src="logo.png" />
    {{/component:logo}}
  </mj-section>
{{/component:header}}
```

Pattern: `{{#component:slug}}...{{/component:slug}}`

#### Extraction (decompose)

```typescript
import { decompose } from '@template/email/render';

// resolve(slug) returns the body the owner's cascade already has for that slug, if any
const { mjml, refs, writes } = decompose(mjmlString, (slug) => existing[slug]?.mjml);
// mjml   - the template with every component's inline body stripped; only override slots stay
// refs   - every component slug the template uses, nested refs included
// writes - { slug, mjml, refs } for each inline body that differs from what the cascade resolves
```

Handles:
- Nested components (depth N): an inline body is decomposed in turn, and its refs bubble up
- A ref with no inline body inherits the cascade's body; nothing is written for it
- The same slug inlined twice with different bodies throws `DivergentDuplicateSlugError`

---

### Variable Interpolation

Three prefixes for variable substitution:

| Prefix | Source | Example |
|--------|--------|---------|
| `sender` | Platform or org info | `{{sender.name}}` |
| `recipient` | Recipient user | `{{recipient.email}}` |
| `data` | Explicit from send call | `{{data.code}}` |

`{{datetime <target> [offset={...}] [format="<format>"] [tz=<TimeZone>]}}` evaluates and prints a
date and time through `@inixiative/json-rules` (`evaluateValue`, `validateValue`, `formatDate`,
`validateDateFormat`). The target may be any token path or loop binding (`data.at`, `call.at`),
`now` / `system.now` (the render's single clock instant), a quoted ISO 8601 date literal
(`"2026-12-01T15:00:00Z"`), or a `json-rules` `DateExpr` (`{"ahead":{"weeks":1}}`,
`{"next":"week"}`, `{"start":{"next":"week"}}`, `{"end":{"this":"month"}}`). Attributes are
optional and may appear in any order: `offset` takes a `RollingExpr` (`{"ahead":{"days":7}}`,
`{"ago":{"hours":2}}`, including `{ "path": "..." }` magnitudes), `format` takes a
[date-fns format](https://date-fns.org/docs/format) (`format="MMM d, h:mm a zzz"` prints
`Nov 26, 2:00 PM EST`; defaults to ISO 8601 `2026-11-26T19:00:00Z` / `2026-11-26T14:00:00-05:00`),
and `tz` takes a canonical IANA time zone id (`isTimezoneId`; defaults to `UTC`). Literal words
inside `format` go in single quotes (`'at'`). Save and render share the same validator
(`datetimeTokenProblems`): invalid formats, unknown time zones, malformed or non-date expressions,
non-rolling offsets, duplicate/unknown attributes, and `{ bind }` references are refused on save and
reported to `onError` (rendering empty) at render time — never silently falling back to UTC. Every
target path and `{ path }` inside a `DateExpr` or `offset` is checked against the lens and collected
as a hydration path; `datetime` is a reserved binding name.

```typescript
import { interpolate } from '@template/email/render';

const html = interpolate(template, {
  sender: { name: 'Acme Corp' },
  recipient: { email: 'user@example.com', firstName: 'John' },
  data: { code: '123456' },
});
```

---

### The email lens

An email renders against four scope roots — `sender`, `recipient`, `data`, `system` — and the
email lens is **four lenses, one per root** (`EmailLens`, `packages/email/src/rules/emailLens.ts`):
a User narrowing for the recipient, the sender model's narrowing, a model or declared-field lens
for `data` (or the opaque bag, addressable at any depth as beneath-Json), and a declared lens over
the system tokens. No bridges between them; a comparison across two roots is a `path` into the
other lens. Everything a template does with a path or a rule goes through it:

- **Tokens and paths** — `walkEmailLensPath` / `emailTokenPathKind` walk the *narrowing* (a slot
  that drops a relation drops its tokens), at save (`validateTokens`), for component expectations
  and in preflight.
- **Rules** — `emailRuleViolations` is the vocabulary (save and `branchOnRuleHealth` at render),
  `emailRuleReferences` the rows a rule names, and `applyEmailLens` + `check` the evaluation:
  evaluation never checks a raw rule, so a lens `where` decides at send what it decides at save. A
  rule inside `{{#each}}` is the array rule it always was (`scopedRule`): one `any` per enclosing
  loop, binding leaves element-relative, root leaves climbing with `$$`; vocabulary, references
  and evaluation all read that one form, and evaluation runs slot-relative against the iterated
  collection pinned to the element in scope (`narrowToElements`, `evaluateScopedRule`). A loop over
  the opaque `data` bag has no lens to fold, so a rule inside it may not read a lens-backed root at
  all (`opaqueLoopIssue`): refused at save (`validateConditions`) and at render. Template save and
  dependent re-validation check the *composed* template, so a cascade-resolved component is judged
  against the embedding template's lens.
- **The builder** — `emailSurface` composes the four exposed surfaces under a presentation root
  `Email` for the lens route: the maps each slot's projection shows, plus a narrowing whose
  `root.relations` turns each slot on and, beneath it, the slot's own shown tree (columns kept per
  path). The picker uses `resolve(source)` to describe fields and `lensScopeSurface(lens, { at })`
  to list values and collections in that same narrowed lens. Fetched options are keyed at the slot's path under `Email`
  (`emailSurfaceSourceValues`). `emailRuleDecoration` offers what
  this template's lens admits: the recipient presets ("Recipient has tag" and "Recipient is in segment"),
  then one branch per slot present.
- **Authoring in the web app.** Communications → Email templates opens the
  [owner library](../../packages/ui/src/pages/EmailTemplatesPage.tsx) for the active user,
  organization or space. Read access allows inspection. The lens and live preview require
  create access. Editing also requires manage on a template owned by the current context.
  Inherited templates stay read-only. Their preview uses the reading owner's scope.
- **Editing modes.** Visual derives editable ranges from the current MJML. Choose a block
  to change its text or attributes. Drag or use the arrow controls to move it among
  siblings in the same column or hero. Components, slots, branching logic and custom
  HTML stay intact. Select one and use Edit in MJML to work directly on its source.
  Undo and redo span both modes. AI chat is a placeholder.
- **Preview drawer.** On desktop the panel stays open until collapsed. On narrow screens
  Open preview opens a modal. Sample data shows fields from the authorized lens.
  The optional preview request field `sampleData` accepts recipient, sender and data
  overrides. The server validates them against the current lens, supplies synthetic
  `sampleDefaults` and computes system values. Overrides stay out of the template
  write, save preflight and delivery. For example, a sample recipient named Maya
  can render a greeting, but Save still requires a fallback for a nullable name.
- **Live preview.** A pause in typing sends the current subject and MJML with the template's
  slug, locale and kind to the owner's preview endpoint. The response supplies sample HTML,
  the rendered subject, inbox line and preflight findings. The sandboxed preview disables
  links and external assets. A previous render is labeled during updates and discarded on
  error or a document change. Only Save writes changes. Inline edits to shared components
  can affect other emails. Preview and Save never deliver a message.
- **Inserting a variable.** The [email story](../../packages/ui/src/stories/email/EmailDrafts.stories.tsx)
  supplies an authorized source and its labels to `EmailVariablePicker`. The shared `LensFieldPicker`
  displays paths. Entering a collection opens a nested scope. Only choosing a value inserts text,
  with enclosing loops supplied by `useEmailVariableScope`. Bare roots such as `{{data}}` have no
  field to render. Replacing the source resets the scope without editing the body. The editor owns
  the selection and [drafts](ZUSTAND.md#editor-drafts). The story simulates saves and sends no email.

**The lens is the row owner's.** `emailLensOwnerOf(owner)` (`packages/email/src/render/owner.ts`) turns
an email row's owner reference into the lens owner the scope binds: an `Organization` or a `Space` is
itself, and a `User`, `OrganizationUser` or `SpaceUser` owner is its user; platform rows (`default`,
`admin`) have none. `emailLensFor(slug, owner)` (`packages/email/src/registry/emailLensFor.ts`)
builds the slug's declared lens (the registry entry's sender and data lenses, the User recipient
over `DEFAULT_RECIPIENT_NARROWING`, a sender slot from the actual sender when no entry declares
one; every prisma slot foreign-key-free and without sensitive fields) and narrows it by the slots stored on the
row — or on the slug's default-tier row when the row carries none. A stored slot is a **later
layer**: it shows exactly what it names and can never turn on what the declared surface does not
(a stored recipient lens naming `sessions` or `accounts` is refused). The lens is scoped to the
owner of the row being saved, edited or rendered (`scopeEmailLens`): tags are platform-owned or the
owner's, segments are the owner's (via `recipient.customerRelationshipsAsCustomer.segmentMembers.segment`), platform
tiers see platform tags and no segments; the link rows are bound the same way — a tag attachment or
segment membership by its far side, a customer relationship by its provider.
`OrganizationUser`/`SpaceUser` rows scope to the person, like the cascade they sit on. The scope
is one of four static declarations in `packages/email/src/rules/scopes/` (tenant owner and sender,
owner only, platform owner with a tenant sender, platform), chosen by `emailScopeFor(owner, sender)`
and written into each slot's **first** narrowing, because json-rules lets a later layer's clamp read
only what its parent shows and these clamps read columns the slot hides. Every owner id is an
optional bind token (`equalsSuppliedBind`: the column exists and equals the token), so an
unsupplied token matches no row; the row's `emailLensBindings(owner, sender)` go to `bindLens`.
**Memberships are the sender's.** At send, `emailLensFor(slug, owner, stored, sender)` also clamps
`OrganizationUser` / `SpaceUser` rows to the sending owner's tree (`senderLensOwner`): an
Organization, OrganizationUser, Space or SpaceUser sender to its organization (the organization and
all its spaces, a space's parent included); a User sender to none; a platform or admin send is
unrestricted. Nothing outside that organization ever shows. The clamp bounds; the lens chooses what
shows inside it. By default (`defaultRecipientNarrowing`) a sender sees its own level only: an
Organization its organization memberships, a Space its own space's memberships, a User none, a
platform or admin both. A stored recipient lens that turns on `organizationUsers` or `spaceUsers`
widens it, still within the organization. Registry sends target the entity's own recipient (an invite's target need not
be a member yet). Without a sender (save, preview, lens) the template owner stands in. The owner
is decided per site: save takes it from the input, the lens and preflight routes from the query/body
(default: platform), and evaluation from `composeTemplate`'s `owner` — the row that won the cascade,
so an Organization row rendered for a Space sender sees the organization's tags. No inheritance up
the tree for now. The picker gets real options for Tag and Segment (`fetchSourceValuesOfEmailLens`, the lens's
`toSourceQueries` run through Prisma by `sourceQueryValues`, keyed onto the `email` surface map by
`emailSurfaceSourceValues`). A source across a bridge returns candidates (`recheck`):
`sourceQueryValues` / `sourceQueryWhere` re-check them with the far side the caller's `farSide`
loads, and refuse them without it. A referenced model's path source points at its own model source
(`sources: { id: { from: 'mapDefaults' } }`), so it offers every row the owner may name, not only
rows already linked down the path. Organization and Space are scoped on both the model and
its ID source: an Organization owner sees itself and its spaces; a Space owner sees itself
and its organization; a User owner sees neither; platform rows leave these two models unrestricted.
The picker uses those same source queries.

**Rendering enforces the projection too.** `interpolate` calls `narrowVariables` before any
token or rule reads a slot. `projectRows` applies both picks and each visit's `where`: hidden list
elements are dropped, hidden to-one relations become null, and a hidden root becomes null.
An unfiltered loop cannot expose a foreign tag through a token while the corresponding rule
would refuse it. Token/path traversal delegates to json-rules' `walkLensPath`.

A route's `filterLens` is a different role: it controls accepted filters and sorting, while
`responseSchema` controls the response. Do not use this projection step to reshape an already
paginated response; its `where` clauses can remove rows from the page.

### Authoring routes

Organizations, spaces and users author their own emails; the platform tiers (`default`, `admin`)
stay superadmin-only for writes. `db:EmailTemplate` and `db:EmailComponent` take
`memberOwnedActions` (with `default` rows readable by every authenticated actor via
`actorIsAuthenticated` so list and read agree, matching tenant inheritance): a member's `OrganizationUser` / `SpaceUser` row is
reached by the member and the tenant's owner, never its admins or viewers, and a space's rows by
the space, not through the organization. Create is `actorOperatesOwnerUserOrManagesOwnerTenant`, as
Segment. Inline component writes decomposed during template or nested component save are checked against
`db:EmailComponent` (`create` / `manage`) so narrow single-row entitlements (e.g. a token with `manage` on one template) or split `tenantPermissionRules` cannot bypass `db:EmailComponent` rules to overwrite shared owner-tier components.

**Kind is the platform's call.** A `system` email skips opt-outs and the unsubscribe link, so an
override keeps the kind of the row it overrides (a tenant's `password-reset` stays `system`), and a
new email may not start as `system` unless the platform starts it: a `default` or `admin` row
(`PLATFORM_EMAIL_OWNER_MODELS`) may be created as `system` (`resolveEmailTemplateKindAtOwner`,
in the save path; R-2026-12-01-01).

| Route | What it does |
|---|---|
| `GET /v1/emailTemplate/info` | Public static grammar: kinds, owner tiers, slug pattern, registered slugs, scope roots, built-in + rail-provided system tokens, default recipient fields, markup syntax/limits, and preflight codes (`PREFLIGHT_CODE_SPECS`), with `guide` pointing to the authenticated `readLens` routes |
| `GET /{organization,space}/{id}/emailTemplates`, `GET /me/emailTemplates` | The owner's rows and every row it inherits down the cascade (`ownerCascadeWhere`), hydrated in the reading owner's scope |
| `POST …/emailTemplates` | Create at the owner (409 if a live row holds the slug) |
| `POST …/emailTemplates/preview` | Render an unsaved draft with sample data and run preflight on that render: html, subject, inbox `previewText`, and each finding located on the draft (`ranges`, or a `target` of `subject` / `previewText` / `email`). `POST /admin/emailTemplate/preview` is the same at any owner (validated via `polymorphicBodyRefinement`). |
| `GET …/emailTemplate/readLens?slug={slug}&locale={locale}` | The authoring lens (`{ source, sourceValues, decoration }`) for a slug at this owner. `GET /admin/emailTemplate/readLens` accepts any polymorphic owner. |
| `GET /admin/emailTemplate` | Superadmin: lists email templates across all owners (filterable via `searchFields`, e.g. `searchFields[ownerModel][equals]=default`) |
| `POST /admin/emailTemplate` | Superadmin: create at any polymorphic owner (`ownerModel` + owner FKs validated via `polymorphicBodyRefinement`, default `'default'`), through the same save path |
| `GET /emailTemplate/{id}` (`read`) | Read a single row with `mjml` hydrated in its owner scope (includes `default` rows for authenticated users) |
| `PATCH /emailTemplate/{id}` (`manage`) | Edit; the merged draft goes through the save path and returns hydrated `mjml`. Components it carries are decomposed and written with it. |
| `GET /emailTemplate/{id}/deleteImpact` (`manage`) | Pre-delete impact: `{ overrideTemplateCount }` across the inverse owner cascade |
| `DELETE /emailTemplate/{id}` (`manage`) | Tombstone the row (`204 No Content`); the slug falls back to the tier above, so delete is "reset to default" |
| `GET /{organization,space}/{id}/emailComponents`, `GET /me/emailComponents` | The owner's components and every component inherited down the cascade (`ownerCascadeWhere`), hydrated in the reading owner's scope |
| `POST …/emailComponents` | Create a component at the owner (`409` on not-deleted duplicate; revives tombstoned natural key in place); supports nested `{{#component:slug}}…` writes with `db:EmailComponent` permission checks |
| `GET /admin/emailComponent`, `POST /admin/emailComponent` | Superadmin component list across all owners (filterable via `searchFields`) and polymorphic create (`polymorphicBodyRefinement`) |
| `GET /emailComponent/{id}` (`read`) | Read a single component with nested components hydrated |
| `PATCH /emailComponent/{id}` (`manage`) | Edit a component (including nested inline components and `inheritToSpaces`); validates cycles and every effective dependent template (owned or inherited) in the editing owner's scope |
| `GET /emailComponent/{id}/deleteImpact` (`manage`) | Pre-delete impact: `{ fallbackTemplateCount, degradedTemplateCount }` across inverse-cascade and inherited templates, verifying fallback health |
| `DELETE /emailComponent/{id}` (`manage`) | Tombstone the component (`204 No Content`) |

**Every template save goes through `saveEmailTemplateAtOwner`** (backed by the no-write `validateEmailTemplateSave` validator), running `assertEmailTemplatePreflightPasses`
before acquiring `withOwnerLock(owner, 'email')` + `db.txn`: a draft with a preflight error is
refused (422) before any lock is held or row is written. All template and component API reads and
save responses return hydrated `mjml` (`hydrateEmailRows`, batched per `(owner, locale)` owner scope — list endpoints hydrate inherited rows in the reading owner's scope, while single-row reads hydrate in the row's own scope),
while Postgres stores decomposed `mjml` so `decompose(hydrated)` round-trips with zero spurious writes. Preview and the save gate share one
service (`emailTemplatePreview`), one render per call (R-2026-12-01-02). Any non-system email
without an unsubscribe link is an error in preflight; `system` and untyped drafts get a warning,
and save also enforces the unconditional `{{system.unsubscribeUrl}}` on every non-system email
(`TokenValidationError`, HTTP 422). Email content errors (`isEmailContentError`) map to 422 in
the error handler.

**Located findings.** `runPreflight` checks the expanded email (scanning MJML tags once per pass);
given the `draft` (the body and subject as the author wrote them) it maps each finding back onto
that draft (`locatePreflightFindings`): a token or rule reading an unresolved field gets the range
of every place it is read in the body (through loop bindings too), or the subject as its target
when only the subject reads it; a button with no link (`buttonsHaveLinks`) or image with missing
`src`/`alt` (`imagesHaveSources`, `imagesHaveAlt`) gets its tag's range when the same tag is in the
source, otherwise the finding stays email-level. Locating never adds or drops a finding.

**Fallback guard.** `tokenGuardedByPresenceCheck(path, fallback)` writes
`{{#if rule={"all":[exists, notEmpty]}}}{{path}}{{else}}fallback{{/if}}`, so an empty string falls
back as well as a missing value. The token validator's "may be empty" hint names the same rule.

**Deferred (documented, not built):**

- **Template variants and liveness** — `variant`, `live`, tombstone revival and flag-selected
  variants remain the proposal in [COMM-014](../../tickets/COMM-014-template-variants-and-untombstone.md).
  The current schema has neither column. `saveScopedRow` revives a deleted natural key in place
  (same id) when it is saved again.

- **Subtenancy brand lock** — an `Organization`-level `spaceEmailPolicy:
  free | locked` (+ locked/required component slugs). On `locked`, the cascade
  stops letting a Space override the locked slugs and save/render
  requires/injects them. The component-inheritance mechanism already exists; only
  the lock/enforcement is missing. No settings table exists today; this would land
  on the `Organization` app-fields fence.
- **FF-gated additive lens grants** — entitlement/module ownership stitches extra
  `data` fields into the lens; the base lens stays static + superadmin-authored.
- **Predicate-composited surfaces** — not pursued (no stable contract to validate
  against); content variation stays in conditional blocks.

### Cascade Resolution

Two separate ownership chains, selected by the sender's tier — a user-actor walks the **user** chain, a tenant/shared sender walks the **org** chain. Both end at the shared `default` floor.

| Context (sender tier) | Resolution Order |
|---------|------------------|
| SpaceUser | SpaceUser → OrganizationUser → User → default |
| OrganizationUser | OrganizationUser → User → default |
| User | User → default |
| Space | Space → Org (if `inheritToSpaces`) → default |
| Organization | Org → default |
| admin | admin → default |
| default | default only |

A Space can inherit a template that resolves a component differently from its Organization even
when the Space owns no email rows. An Organization template or component with
`inheritToSpaces: false` can hide a default that the Space still uses. Delete previews check real
Spaces under those Organizations in the same locale, alongside owners with their own components.
Each affected template counts once, with a degraded result taking precedence over a healthy fallback.

This cascade happens automatically during compose - `composeTemplate` and `composeComponent` handle lookup based on the ownership context.

---

### Render Pipeline

The render pipeline has two phases:

```
┌─────────────────────────────────────────────────────────────┐
│  PHASE 1: Compose (once per template)                       │
│  composeTemplate(slug, ctx) → { id, mjml, subject, kind }   │
│     └── fetchComponentResolutionOfTemplate(mjml, ctx)       │
│         └── fetchComponentsThroughOwnerCascade → fetch components → replace refs │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  PHASE 2: Interpolate (per recipient)                       │
│  for (recipient of recipients) {                            │
│    interpolate(mjml, { sender, recipient, data })           │
│      └── evaluateConditions ({{#if rule=...}})              │
│      └── substituteVariables ({{sender.*}}, etc.)           │
│  }                                                          │
└─────────────────────────────────────────────────────────────┘
```

**Phase 1** happens once - fetch template, expand all `{{#component:slug}}` refs.

**Phase 2** happens per recipient - evaluate conditionals and substitute variables.

#### Compose

```typescript
import { composeTemplate, composeComponent } from '@template/email/render';

// Compose a full template
const { mjml, subject, kind } = await composeTemplate('welcome', {
  ownerModel: 'Organization',
  organizationId: org.id,
  locale: 'en',
});

// Compose a single component (for editor preview)
const { mjml } = await composeComponent('header', {
  ownerModel: 'default',
  locale: 'en',
});
```

#### Interpolate (per recipient)

```typescript
import { interpolate } from '@template/email/render';

const recipients = [user1, user2, user3];

for (const recipient of recipients) {
  const html = interpolate(mjml, {
    sender: { name: 'Acme Corp', logo: 'https://...' },
    recipient: { name: recipient.name, email: recipient.email, role: recipient.role },
    data: { code: generateOtp() },
  });

  // Now render MJML to HTML and send
}
```

`interpolate(template, variables, onError?, { locale, existingTargets, lens })` and
`evaluateConditions(template, variables, onError?, existingTargets?)` take an optional
`onError: RuleErrorSink` (`(issue: RenderIssue) => void`, `RenderIssue = { kind:
'rule' | 'token' | 'each', path?, detail }`). Render has one behaviour: a block whose
rule is degraded (`branchOnRuleHealth`: a required binding missing, the lens no longer admits
the rule, a row it names is gone) or throws renders nothing; an `{{#each}}` whose
filter throws renders nothing; a token that resolves to nothing, to an object, or to
an unknown root renders **empty** — never the literal `{{…}}`. Every such case is one
issue in the sink. Save is where the lens decides (`validateTokens`,
`validateConditions`), so at render an issue means drift since save, not authoring.

---

### Save Pipeline

Coordinates template + component persistence:

```typescript
import { saveEmailTemplate } from '@template/email/render';

const { template, components } = await saveEmailTemplate(
  {
    slug: 'welcome',
    name: 'Welcome Email',
    subject: 'Welcome, {{recipient.firstName}}!',
    mjml: '<mjml>...</mjml>',
    ownerModel: 'Organization',
    organizationId: 'org_123',
    locale: 'en',
  },
  { lens, lensFor }, // optional: validate tokens/rules against the email lens; re-check dependents
);
```

Pipeline steps:
1. Validate MJML syntax (`validateMjml`) and conditional rules in `mjml` and `subject`
   (`validateConditions`): fail fast instead of shipping a render-time time-bomb
2. Look up every referenced slug through the owner's cascade (`fetchComponentsThroughOwnerCascade`)
3. Extract components (`decomposeNodes`): inline bodies that differ from the cascade become component writes
4. Refuse component reference cycles (`validateNoCycle`)
5. Save components + template in one transaction (`db.txn`), then expand the saved template and
   validate conditions and tokens on the composed MJML (`validateTokens`); a non-system template
   must carry an unconditional `{{system.unsubscribeUrl}}`. With `lensFor`, every template that uses
   a saved component is re-validated (`validateDependents`). Component MJML is a fragment, so it is
   not run through the full-document MJML validator.

---

### MJML Validation

```typescript
import { validateMjml } from '@template/email/validations/validateMjml';
import { MjmlValidationError } from '@template/email/errors/MjmlValidationError';
// Both are also re-exported from the package root: '@template/email'

try {
  await validateMjml(mjmlString);
} catch (err) {
  if (err instanceof MjmlValidationError) {
    // err.issues: MjmlIssue[]
  }
}
```

---

### Send Pipeline

Outbound email is **event-driven** and runs as two BullMQ jobs — never a direct client
call. Business logic emits an app event; the email bridge enqueues the **planner**
(`planEmailDeliveries`), which fans out one **deliver** job (`deliverEmail`) per recipient.

```
emitAppEvent(name, data) → email bridge → planEmailDeliveries (planner) → deliverEmail (per recipient)
```

`PlanEmailDeliveriesPayload` is `{ eventName, template, data }` — no caller-supplied recipients.

#### Registry (`packages/email/src/registry/emailTemplateRegistry.ts`)

Each template slug maps to an `EmailEntry` describing how to resolve its data + recipients
from the event — all as **lenses** (`@inixiative/json-rules`), resolved in the worker:

```typescript
type EmailEntry = {
  entity: LensNarrowing;         // the record the email is about, with bound where
  sender: Sender;                // identity the email is sent AS, read off the entity
  recipients: RecipientTarget;   // { where } — the target only; the shape is the template's recipient lens
  cc?:  RecipientTarget;         // addresses only
  bcc?: RecipientTarget;
  data: RuleLens;                // declared model/field lens for the data slot
  render?: RenderSpec;
};
```

#### Sender (`packages/email/src/registry/sender.ts`)

The identity an email is sent *as* — a discriminated union keyed on `CommunicationLogSenderModel`
(`platform | admin | User | Organization | Space | OrganizationUser | SpaceUser`).
Identity (from-address/display, via `fetchSenderRowThroughLens`/`resolveFromAddress`) is separate
from branding (which template), which the cascade resolves. `fetchSenderRowThroughLens` loads the sending row
through its lens (`lensFor(type)`, scalar columns) as the `sender` variable, so `{{sender.*}}`
reads what the sender slot's lens declares; a platform or admin send has no `sender`. The
platform's own name and URL are system tokens: `{{system.platformName}}`, `{{system.webUrl}}`. `senderToOwnerScope(sender)` maps a sender to
its own owner tier — user-actors keep their tier (`SpaceUser`/`OrganizationUser`/`User`), and
`platform → default` (the one bridge between the two enums) — then the cascade walks that tier's
chain (user or org) down to the `default` floor, carrying the user id for interpolation.

#### Planner (`planEmailDeliveries`)

1. Resolve the entity lens; bail if missing or no email adapter is registered.
2. Resolve the template row for the sender's scope and build the owner-scoped email lens from that
   row; fetch recipients in one batch through its **recipient lens** with the entry's targeting
   `where` (`narrowSlotLensToRowsMatching`), pruned to what the lens picks plus what its `where`s read. The
   delivery job carries the recipient's id, the bound targeting `where` and the cc / bcc rules — no
   addresses: `deliverEmail` re-reads the recipient through the lens at send time with the
   targeting re-checked (`not_found` once it no longer matches), resolves cc / bcc through the same
   recipient lens (owner- and sender-scoped relations; the registry `where` picks the people), and sends to — and records on the log — the recipient's current
   email, so nothing hidden rides the queue and the email shows the recipient as they are when it
   goes out. Then resolve each recipient's email `Contact` (settings + deliverability
   live there).
3. **Find-or-create** a `queued` `CommunicationLog` row keyed on the per-recipient `idempotencyKey`
   — the at-most-once fence, durable beyond BullMQ's retention window (P2002 race → re-read).
4. Enqueue `deliverEmail` with the log id. A fan-out wider than `EMAIL_SLOW_LANE_MIN_RECIPIENTS` runs on
   the **slow lane** (enqueued concurrently, at the lowest queue priority so other work goes first); smaller sends
   stay fast. See [JOBS.md § Fast and Slow Lanes](./JOBS.md#fast-and-slow-lanes).

#### Deliver (`deliverEmail`) — per recipient

The body lives in `apps/api/src/lib/email/deliverEmailMessage.ts`; `deliverEmail` is its job wrapper. **The claim reads
the row and nothing else: only a `queued` row is open.** `sending`, `sent`, `failed`, `suppressed` and
`undeliverable` are all closed — a retry, a duplicate job, or a re-dispatch never resends. A crash between
claim and the recorded outcome leaves `sending` for a person to resolve (an explicit resend with a staleness bound), never
for the claim to reopen.

1. Load the log; **skip unless `queued`**.
2. **Resolve** the template via the cascade (`renderEmailTemplateWithFallback`) → subject/mjml + `kind` + `emailTemplateId`.
   The recipient is loaded through the lens of the row that won the cascade (`composed.owner`) and
   the sender (`recipientVariables`), and a model-lens data slot is re-read the same way from the
   payload's `data.id`; a recipient or data entity that no longer resolves → `failed` with
   `reasonCode: not_found`, no send. Rendering is `renderForRecipient` (`apps/api/src/lib/email/renderForRecipient.ts`). Rules evaluate through that lens; a referenced
   segment whose own rule is degraded leaves the live set first (`fetchReferenceKeysExcludingDegradedSegments`).
   A content error (`isEmailContentError`: render, parse, MJML, token, condition) → `failed` with
   `reasonCode: render_failed`, no retry. Any other error before the claim (database, verifier) throws with
   the row still `queued`, so the job retry picks it up — nothing has been sent.
3. **Gate ① scope** — `inScope` rebac read-check. STUB pass-through today (see COMM-005).
4. **Gate ② settings** — `canDeliver(kind, contact)`: honor `acceptedKinds` opt-outs; `system` always
   delivers; a non-`system` send with no `Contact` → `suppressed`.
5. **Deliverability** — bouncer pre-flight, cached on `Contact.deliverability` (TTL 30d); `undeliverable`
   → mark `undeliverable`, no send.
6. Render `mjml2html` (content error → `render_failed`) and add `List-Unsubscribe` +
   `List-Unsubscribe-Post` headers (non-`system`).
7. **Claim** the send — atomic compare-and-set `queued → sending`; a racing/retried sibling that loses the
   claim bails (no double-send).
8. Send with `Idempotency-Key: <communicationLogId>`. Failures the provider definitely did not accept — a
   rate limit or a 5xx — retry inside the claim, up to five retries backing off 2→32s. Everything else
   closes on the first attempt: a 408 or network failure (`ambiguous_timeout` — the provider may have
   accepted it), a quota wall (`quota_exceeded`), auth, validation, not found. Once worker shutdown
   begins, the backoff wakes early and the next failure is recorded instead of retried, so a deploy never
   force-exits mid-backoff and strands the row in `sending`. Then `sent`
   (+ `providerMessageId`) or `failed` with a `reasonCode`; the failure is recorded, not thrown. **Every
   terminal write is CAS-guarded** so a sibling can't clobber a `sent` row; if recording the outcome itself
   fails, the job retries and meets the `sending` row.

`CommunicationLog` persists `evaluatedMjml`, `variables` and `renderIssues` alongside delivery metadata
and audit references. Variables currently include the hydrated recipient, not just its delivery fields.
The retention/projection boundary for that snapshot remains a design question in FEAT-021.
`evaluatedMjml` and `variables` are in `SENSITIVE_FIELDS`, because an email can carry a sign-in or reset link:
events and logs mask them, and a tenant's list filters cannot reach them. Superadmins read who each email was
addressed to, its status and why it failed at `/api/admin/communicationLog` (the superadmin app's Email log), which never
returns those two.
Recompose the recorded template/component versions through their audit references (see
[Template Versioning & Recompose](#template-versioning--recompose)).
Idempotency keys are event-anchored, hash-last: planner `{event}:{template}:{hash(data)}`; deliver adds
`{hash(sender)}:{email}:{hash(contents)}`. Intentional resends are distinct events, never key mutation.

#### Render issues — behaviour lives in the registry entry

`renderEmailTemplateWithFallback` renders subject and body, collecting `RenderIssue`s. What happens next is
declared on the template's code registry entry (`packages/email/src/registry/emailTemplateRegistry.ts`,
`render: { onIssue, substitute }`), never on the row:

- **subject issue** — always fatal for that render (a truncated subject is never sent).
- **`onIssue: 'platform'`** (default) — a tenant-scoped render with any issue, or one that cannot
  be composed (including a platform template embedding a broken tenant-overridden component), is
  re-rendered at the platform scope (`default`) for the same slug: unbranded but stable, so the
  mail still goes out. It must render clean or the send fails. A send whose own scope is already
  platform (`default` or `admin`) has nowhere to fall back to and fails.
- **`onIssue: 'fail'`** — opt-in for a template that would rather wait and be fixed: any body
  issue throws `EmailRenderError('render_failed')` → the CommunicationLog is marked `failed`
  (`reasonCode: render_failed`) and the job returns without retrying.
- **`onIssue: 'degrade'`** — the send proceeds with the failing blocks and tokens rendered
  empty; the issues are stored on `CommunicationLog.renderIssues` and logged.
- **`substitute: '<slug>'`** — a different template rendered instead of the platform fallback,
  with the primary's sender, recipient and variables. Same clean-or-fail rule. A substitute may
  not itself name a substitute.

A fallback or substitute renders its own content through the **primary** template's lens — its
owner clamps and stored recipient targeting — so it never sends what the primary would refuse: a
recipient outside the primary lens is `not_found`.

A non-system template rendered for a recipient with no contact row fails
(`unsubscribe_unavailable`) before anything is sent: the unsubscribe link is not optional.

### Template Versioning & Recompose

"What was sent" stays reconstructable after templates and shared components are edited. Live
`EmailTemplate`/`EmailComponent` rows keep using **slug refs** (late-bound through the cascade — a
Space override can be added or evacuated and existing templates re-resolve live). The **version graph
lives in the audit log**:

- Every edit already writes an immutable `AuditLog` snapshot (`after` = full content). The
  `emailVersioning` hook additionally stamps `AuditLog.componentVersions` — a `{ slug → child snapshot
  audit-log id }` map of the snapshots the row's children currently resolve to. A template snapshot
  points at its component snapshots, recursively: a traversable version tree, each version's content
  stored once and shared by reference when unchanged.
- **Backprop walk** (`apps/api/src/hooks/emailVersioning`): a component change — content edit, or an
  override created/deleted that shifts resolution — spawns fresh snapshots for every ancestor whose
  resolved children moved, stopping a branch where an override shadows the change. Saves run
  **children-before-parent** so a parent snapshot pins children that already exist; the hook registers
  *after* the audit hook so the changed row's snapshot exists when the walk runs.
- **Send pins the version**: `deliverEmail` records the template's current snapshot id on
  `CommunicationLog.emailTemplateAuditLogId`.
- **Recompose** (`recomposeCommunication`, `apps/api/src/lib/email/recompose.ts`): returns
  `CommunicationLog.evaluatedMjml` when present (the send-time interpolated MJML). When
  `evaluatedMjml` is null, it falls back to `recomposeSnapshot(CommunicationLog.emailTemplateAuditLogId)`,
  which walks `componentVersions` recursively and expands each pinned child snapshot into its
  `{{#component:slug}}` block for a save-time reconstruction with `{{variable.*}}` placeholders intact.
- **Seeds**: the `packages/db` seed can't import `registerHooks`, so the canonical seed runs through
  `apps/api/scripts/seed.ts`, which registers all hooks first — seeded system templates get their
  initial snapshots. Email seed files are `savedByApp`: the api seed persists them through
  `emailSeedSavers` (`saveComponents`, the api `saveEmailTemplate`), so a seeded row meets
  the guards its save runs (a template: MJML, conditions, lens tokens, rule references; a component:
  MJML, conditions, rule references) and one that would not validate fails the run. They seed last,
  after the cron jobs. The `packages/db` seed alone refuses them.

### Rule References (the rows a rule names)

A `{{#if rule=…}}` block can name a row — "recipient is tagged X", "recipient is in space Y". Those
edges are persisted so that "who references X" is an index and a stale rule is never evaluated
(INFRA-030).

- **`RuleReference`** (`packages/db/prisma/schema/ruleReference.prisma`): one row per
  (source row → target row), false-polymorphic on both ends — `sourceModel` + one typed FK per
  rule-bearing model (`sourceEmailTemplateId` / `sourceEmailComponentId` / `sourceSegmentId` / `sourceEntitlementId`), `targetModel` + one typed FK per
  referenceable model (`targetTagId`, `targetOrganizationId`, `targetSpaceId`, `targetSegmentId`, and one per rebac resource an entitlement's `where` can name), both axes in `PolymorphismRegistry`.
  Real relations on both ends: the source side cascades, the target side is left to `SET NULL` on a
  purge. Edges are written by the sync (create, delete, restamp) and stamped by `ruleReference:target`.
- **Which models are referenceable is the registry's answer, not any surface's.**
  `RULE_REFERENCEABLE_MODELS` (`packages/db`) is the `targetModel` axis of
  `PolymorphismRegistry.RuleReference`; the referenced-side hook registers on it.
- **A rule-tracked lens has one spelling per reference: the row's `id`, never an FK column.**
  `omitForeignKeys(lens)` (`packages/db/src/lens/omitForeignKeys.ts`, the same shape as `omitSensitiveFieldsFromLens`) omits every FK
  column of every model (`foreignKeyColumns`, dual polymorphism ids included), wherever it appears; each rule-tracked lens wraps
  itself in it and declares its own id sources. Each model-rooted lens of the email lens
  (`emailLens`, `packages/email/src/rules/emailLens.ts`) wraps in `omitSensitiveFieldsAndForeignKeys` and declares
  `sources: { id: { label: 'name' } }` (or `sources: { id: true }` for a model without a
  `name`) as a `mapDefaults` entry for each of `RULE_REFERENCEABLE_MODELS`, so the id answers on
  every path to the model. The default
  recipient lens reaches `tagAttachments.tag`, `spaceUsers.space`, `organizationUsers.organization`
  and `customerRelationshipsAsCustomer.segmentMembers.segment` (`id`, `name`); a relation the lens does not declare
  is refused at save. The api's `emailLensFor(slug, owner)` builds the owner-scoped lens; the
  builder gets `emailSurface` of it (which strips clamps and sources), while save and evaluation keep the lens
  itself (`defaultEmailLens` when none is threaded) — extraction never runs on the exposed
  surface. Adding a referenceable model = a registry entry + an FK column (the hook and email's
  sources derive); a surface that reaches it declares its own labeled id source.
- **Extraction is the lens's** (`ruleReferences(lens, rule)`, `packages/db`): `describeRuleSources`
  (json-rules ≥ 3.0) reports the values a rule names at each source, and a source on a model's
  id field is a row reference. Nested and dotted spellings are one path; a `path`/`bind` leaf at a
  source — or an operator that describes the row without naming it (`contains`, `between`) — is
  `dynamic`: no save can check which rows it names, so save refuses it (`dynamicRuleReferences`;
  email throws `RuleReferenceError`, a segment's conditions fail validation). When save is handed a lens (the api
  always is), its condition gate (`validateConditions`) refuses any rule path the lens does not
  resolve — an FK spelling or typo path is a 422, never a silently unregistered rule; `branchOnRuleHealth`
  asks the same question at render through `ruleVocabularyIssues`. With no lens there is nothing
  to decide and only extraction runs.
- **Edges are written by one hook over one declaration table.** `RULE_REFERENCE_SURFACES`
  (`apps/api/src/hooks/ruleReference/surfaces.ts`) declares each rule-bearing model: its rule
  columns, a label, the lens a row's rules are read under (`emailLensFor` for email rows, the
  owner-bound customer-relationship lens for segments) and the storage wrapper that reads rules out of the
  stored value (MJML and subject for email, a condition tree for segments). The `ruleReference`
  after-hook runs on every write to those models. When a row's rule columns differ from the
  pre-image, it first checks the changed columns: `deadRuleReferences` (`packages/db`) reads the
  rows they reference and reports each one that is soft-deleted, or absent from its scope's owner
  scope (the lens's id source), as `{ model, id, state: 'deleted' | 'missing' }`. Any such row
  refuses the write: `assertRuleReferencesExist` (`packages/db/src/validations`) throws a
  `RuleReferenceError` carrying that list, which the API error handler answers as a 422 with `details`. A column resent unchanged is not
  checked, so a subject-only edit passes over a body naming a dead tag. That is how an Organization
  template cannot name another organization's tag or segment. Then it calls
  `syncRuleReferenceEdges(source, references)`, the one edge writer, which mirrors exactly what the
  rule references: it set-diffs (survivors keep their row), locks the referenced rows with
  `db.findForUpdate`, stamps each edge with its target's `deletedAt`, and never refuses. Revive
  regenerates through `syncRuleReferences(model, rows)` with the revived rows read whole, no check. Adding a rule-bearing
  column means adding a declaration entry and a source FK on `RuleReference`.
- **Staleness lives on the edge, as two signals rather than a computed flag.** A soft delete of a
  referenced row is copied onto every edge naming it by `ruleReference:target` (one
  `updateManyAndReturn`, matched on `(targetModel, targetId)`, cleared on undelete); a
  purge `SET NULL`s the typed FK and leaves `targetId` naming the row that went. The referenced
  axis is dual-polymorphic ([DATABASE.md](DATABASE.md#false-polymorphism)): the FK is the relation and may go
  null, `targetId` is the name and never changes. The false-polymorphism rules hook writes `sourceId`
  and `targetId` from the set typed FK on create (`dualPolymorphismId` on the registry axis), refuses a
  row where they disagree, and the immutable-fields hook refuses any update to an edge's typed FKs
  or dual polymorphism ids, so the only updatable column on an edge is its `targetDeletedAt` stamp.
  `ruleReferenceTargets(edges)` reads both from the edge rows alone (each target as `existing`, `deleted` or `purged`), so consumers
  write `include: { sourceRuleReferences: true }` and never grow that include as models become
  referenceable. At render, `composeTemplate` reads the template's edges plus those of the
  components the cascade resolved into one live set, and every branch goes through **`branchOnRuleHealth`**
  (`@template/shared/rules`) — the one fork a stored rule is evaluated through anywhere.
- **`branchOnRuleHealth(health, { degraded, sound })`** asks, at evaluation and against the current lens,
  whether the rule can be evaluated correctly — two questions: every binding it requires is
  supplied (`bindOptional` marks the ones that may be left out and resolve to null), and it is
  still valid — the lens admits it (`validateRuleInLens`, so a lens change after save degrades
  the rule instead of silently narrowing it) and every row it names is in the live set the caller
  confirmed (absent set = nothing confirmed = every reference missing). Degraded means "do nothing
  new, say why": in email that is a rule issue, never a match, and the registry entry's `render`
  spec decides the send; existing state is never touched by a degraded rule. Sound runs
  the caller's evaluator. Extraction (`ruleReferences`) lives in `packages/db` with the registry
  that knows which sources are ids; the live set comes from the caller's own read, locked when the
  sound arm decides money. Nothing about degradation is stored. Client hard deletes stay prevented
  (`preventHardDelete`).
- Component references (`componentSlugs`) stay slug-keyed and do **not** ride this table: they
  resolve through the owner cascade at read time, so an id persisted at save would be wrong the
  moment an override appears.

---

## Delivery Gate and Outcome Logging (`apps/api/src/lib/messaging`)

`canDeliver(kind, contact, customerRelationship?)` (`apps/api/src/lib/messaging/canDeliver.ts`) is the shared delivery gate: `system` always delivers; otherwise the kind must be in `contact.acceptedKinds` (and, when given, `customerRelationship.acceptedKinds`). `recordCommunicationOutcome` (`apps/api/src/lib/messaging/recordCommunicationOutcome.ts`) writes delivery outcomes to `CommunicationLog`.

---

## Notifications

TODO: Implement notification system

### Planned: Novu

[Novu](https://novu.co/) for multi-channel notifications:
- Email
- In-app
- Push
- SMS

```typescript
// Future pattern
await notify(user.id, 'inquiry.received', {
  inquiryId: inquiry.id,
  senderName: sender.name,
});
```

---
## SMS

Not implemented today.

---

## Webhooks

Existing webhook system. See [HOOKS.md](HOOKS.md) for webhook delivery.

```typescript
// Current: webhooks sent via sendWebhook job
db.onCommit(() => enqueue('sendWebhook', { ... }));
```

---
## Communication Preferences

Per-channel opt-in/opt-out lives on `Contact.acceptedKinds` (`CommunicationKind[]`), gated by
`canDeliver(kind, contact)` in the deliver path (gate ②). `system` always delivers; `platform`/`activity`
are opt-out (default on); `marketing` is opt-in. Every `User` gets an email `Contact` at creation
(`userEmailContact` after-create hook), so the settings always exist to honor.

**Unsubscribe** (non-`system` emails):
- A signed **HMAC capability link** binds the exact `{userId, contactId, kind}` intersection
  (`apps/api/src/lib/email/unsubscribe.ts`, keyed off `BETTER_AUTH_SECRET`) — the link can only drop that
  one kind for that one contact. No DB token row; stateless, re-derived.
- `List-Unsubscribe` + `List-Unsubscribe-Post` headers (RFC 8058 one-click) point at a public,
  **POST-only** endpoint (`apps/api/src/routes/unsubscribe.ts`, mounted pre-auth). POST-only so a GET
  prefetch (scanners, Safe Links, hover previews) can never unsubscribe anyone.
- Non-`system` templates **must** contain an *unconditional* `{{system.unsubscribeUrl}}`, enforced at
  save (`saveEmailTemplate` — checks the composed body with conditional blocks stripped). The URL is a
  platform-injected `system`-lens value (set per-kind in `renderEmailTemplateWithFallback`), not recipient data.
- Rich preference management (toggle all kinds) is the **authenticated in-app** surface, rebac-governed —
  not the link. The emailed link is deliberately the narrow one-click only.

**Deliverability** is distinct from preference: the bouncer verdict is cached on `Contact.deliverability`
(+ `deliverabilityCheckedAt`); a confirmed `undeliverable` address is skipped pre-send (the suppression
seam — post-send bounce/complaint webhooks will write here too). Distinct again from `Contact.verifiedAt`
(channel-ownership — see COMM-004).

> **Auth boundary:** anything that *logs a user in* (sessions, magic links, email verification) is
> **better-auth**'s; the platform `Token` model is for API keys + scoped non-auth capabilities. The
> unsubscribe link is neither — it's a self-verifying signed capability, the right tool for an
> unauthenticated, possibly-non-user recipient.

### Tickets
- **COMM-003** — Sender + CommunicationLog (this pipeline).
- **COMM-004** — Contact channel-ownership verification (gate `verifiedAt`).
- **COMM-005** — rebac scope → Prisma (gate ① engine; `inScope` is the stub).

