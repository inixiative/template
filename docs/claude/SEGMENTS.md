# Segments

<!-- toc:start -->

## Contents

- [Purpose and ownership](#purpose-and-ownership)
- [Static and dynamic membership](#static-and-dynamic-membership)
- [Members set by hand](#members-set-by-hand)
- [Rule health and references](#rule-health-and-references)
- [API](#api)
- [Web navigation](#web-navigation)
- [Events and email integration](#events-and-email-integration)
- [Remaining work](#remaining-work)
- [Source map](#source-map)

<!-- toc:end -->

## Purpose and ownership

A segment is a named set of a provider's `CustomerRelationship` rows. Its owner is a User,
Organization or Space (`ProviderModel`), and every member must be a customer relationship
belonging to that provider. Segment rules do not describe an unrestricted set of users.

`CustomerRelationship` is the rule root. `customerRelationshipLens` declares the fields and relations that
rules may read, including contacts, tags, received communications and other segment
memberships. `segmentRuleLens` narrows it to what a segment's rule may read: everything except a
customer's `id` (see [Members set by hand](#members-set-by-hand)).
`resolvedCustomerRelationshipLens(ownerModel, ownerId)` binds the provider scope.
Shared lens conditions also restrict related tags and communications to the permitted owner.

## Static and dynamic membership

Every segment has `conditions`. A static segment is computed after creation or a rule
change; a dynamic segment also reacts to customer changes.

- `reconcileSegment` evaluates the whole set through `toPrisma` and applies a membership diff.
- `reconcileCustomerRelationshipSegments` accepts `{ customers: [{ customerModel, customerId }] }`, finds
  those customers' relationships in one query, and reconciles them a provider at a time: one
  `fetchLens` hydrate per page of relationships, `check()` per dynamic segment in dependency order,
  and one membership diff per segment for the whole page. It is a plain job, not superseding: two runs
  over the same customer read not-deleted rows, so the second only repeats work. Enqueue it through
  `enqueueSegmentReconcileForCustomers` (`apps/api/src/modules/segment/lib/enqueueSegmentReconcileForCustomers.ts`),
  which drops duplicates and chunks customers into jobs of up to 2,000: an event that carries many
  rows (`tag.deleted`) batches them rather than queuing one job per row.
- `reconcileEveryHealthyDynamicSegment`, seeded for 04:00 UTC, queues healthy dynamic segments in dependency order.
  It is the backstop for writes that do not emit business events.

A rule may count back from today ("emailed in the last 30 days"). The passing of time emits no event, so
a dynamic segment adds or drops such a customer at the next event about them, or at the 04:00 run. A static segment keeps the answer from when it was computed.

Controllers emit business events; event handlers enqueue reconciliation jobs. Reconciliation
is not a lookup performed inside a model's write hook. Changing dynamic to static preserves
membership; changing static to dynamic schedules a fresh reconciliation.

## Members set by hand

`SegmentMember.manualMembership` includes or excludes one customer whatever the rule says:

| `manualMembership` | Row | Meaning |
| --- | --- | --- |
| `null` | as reconcile left it | The rule decides |
| `included` | not deleted | A member, even when the rule stops matching them |
| `excluded` | soft-deleted | Out, even when the rule matches them |

`PATCH /segment/:id/segmentMembers` takes `[{ customerRelationshipId, manualMembership }]` and needs
`manage` on the segment. Setting `null` hands the customer back to the rule, which decides for them
at once, in a static segment too; under a degraded rule they stay where they were. The whole batch is
one transaction (`updateManualSegmentMemberships`).

- Reconcile neither counts nor writes a row where it is set: every read and write in
  `applyMembershipDiff` asks for `manualMembership: null`, checked again when the row is written, so a
  choice made while a reconcile runs still stands.
- A change by hand and a reconcile both insert the missing rows in customer order, then lock every row
  they name with `db.findForUpdate`, then update. In any other order the two deadlock when they name
  the same customers.
- `segment.manualMembershipsUpdated` records who set what. Its handler publishes the customers who
  moved and reconciles them, which brings the segments built on this one up to date.
- An excluded customer is a soft-deleted row, so the member list leaves them out;
  `GET /segment/:id/segmentMembers/excluded` lists them. Restoring a deleted segment does not bring
  them back, because a restore revives only the rows deleted with it.
- A hand-picked audience is a segment whose rule matches nobody (`{ "any": [] }`) with its customers
  included. A rule cannot name a customer by id: a list in the rule is rewritten whole on every add,
  and it would be a second way to say the same thing.
- A customer cannot leave a segment. It is the owner's grouping, and its rule is hidden from its
  members; what people leave is what it gives them (an email opt-out, or the joinable thing's own
  leave action). Customer-facing reads never carry `manualMembership`, and cannot search or sort by it.

## Rule health and references

The save gate validates the lens vocabulary and refuses self-reference, cycles, unsupported
path-to-path comparisons, and references outside the owner's not-deleted segments. `RuleReference`
edges record named segments. Health is derived from those edges and their dependency closure;
a not-deleted segment can be degraded because a segment it depends on is degraded.

Owner reads include `ruleIssues`. Customer-facing membership reads expose segment identity,
name, owner, type and creation date, without the rule or its issues. Degraded segments retain
their existing membership and are skipped by continuous reconciliation, the nightly reconcile and fan-out
selection. Evaluation errors still fail jobs and use normal retries.

## API

Paths below are relative to `/api/v1`:

| Operation | Routes |
| --- | --- |
| Read, update, delete a segment | `/segment/:id` |
| List members | `/segment/:id/segmentMembers` |
| Include, exclude or hand back customers | `PATCH /segment/:id/segmentMembers` |
| List the customers excluded by hand | `/segment/:id/segmentMembers/excluded` |
| List owned segments or memberships | `/me`, `/user/:id`, `/organization/:id`, `/space/:id`, each with `/segments` or `/segmentMemberships` |
| Read the authoring lens for an owner's segments | `/me/segment/readLens`, `/organization/:id/segment/readLens`, `/space/:id/segment/readLens` |
| Create a segment | `/me/segments`, `/organization/:id/segments`, `/space/:id/segments` |
| Estimate rule reach without saving | `POST /me/segments/estimateReach`, `/organization/:id/segments/estimateReach`, `/space/:id/segments/estimateReach` |

`GET /segment/info` (public) describes what `conditions` may read: every field `segmentRuleLens`
exposes (dotted path from `CustomerRelationship`, kind, enum values, list relations, and `sourced` fields that
take the id of a row the owner may name), built with `projectLens` (`lensFields` in
`@template/shared/rules`). `conditions` is tagged `rule`: its grammar is `@inixiative/json-rules` and
is not restated. Its `guide` says what each key means.

The owner's `segment/readLens` is the authoring lens a rule editor takes: `{ source, sourceValues, decoration }`,
as the email template lens route sends it. `source` is what a rule may read, `sourceValues` names the owner's
own and the platform's tags and the owner's own segments, and `decoration` (`segmentRuleDecoration`) is what
the picker offers and calls each thing:

- **Presets**, a whole condition with one value left to pick: "User has tag", "User was emailed in",
  "Customer is in segment" and the opposite of each. An organization or a space has no user, so "none" holds
  for it too; the negative user presets also require that the customer is a user. "Emailed" counts every
  email the lens shows: the owner's own and the platform's.
- **Branches** to the user, organization or space behind the customer, which the picker does not offer by itself.
- **Labels**, written by hand in the library's two lists. `labels.models` names a model and its fields wherever they
  show (`User`, `User.email`), so a contact's type is named once for a user, an organization and a space.
  `labels.paths` names one place, counted from where the editor starts: `createdAt` is "Customer since" here, and
  `sender` and `recipient`, which may both be a `User`, have their own names in the email editor. A branch has no
  label of its own; it takes its model's. What both editors call the same is in `SHARED_MODEL_LABELS`
  (`@template/shared/rules`). A field added to the lens shows its schema name until it is named.

A decoration never changes what a rule may read or means.

Reach accepts `{ conditions }` and returns `{ count }`, using the same rule and reference
admission checks as saving. Existing route permissions govern each owner context.

## Web navigation

The web sidebar nests two pages under **Segments**, in personal, organization and space contexts:

- **Owned** — `/segments/owned`: the provider's segments, with rule-health status.
- **Memberships** — `/segments/memberships`: segments the current customer belongs to.

`/segments` redirects to Owned while preserving organization, space and spoof context.
`SegmentsPage` receives `view: 'owned' | 'memberships'`.
The pages are read-only. Conditions are still authored through the API. What a segment rule editor needs is served
(`segmentContextQueries(context).lens`), but no page renders one yet.

## Events and email integration

Membership diffs publish two event pairs: `segment.membersAdded` / `segment.membersRemoved`
for the owner, and `customerRelationship.segmentsAdded` / `customerRelationship.segmentsRemoved` for the customer.
Owner events refetch the segment's member-list channel. For User customers, customer events
send a targeted `meReadManySegmentMemberships` refetch to that user's sockets. Segment deletion
captures member IDs before the members are tombstoned with it and publishes the removals too. A
removed member is tombstoned, not deleted, so the rules naming it are degraded; one that comes
back is revived (`revive` in `applyMembershipDiff`).

The email recipient lens exposes `customerRelationshipsAsCustomer.segmentMembers.segment`. Its owner scoping,
reference admission and degraded-segment filtering constrain which memberships a template
can inspect. See [COMMUNICATIONS.md](COMMUNICATIONS.md#the-email-lens).

## Remaining work

- `RECONCILE_TRIGGERS` covers the lens's reached models, but registry coverage is not proof of
  every writer emitting an event. `customerRelationship.created`, `user.updated`, `tag.deleted`,
  `tagAttachment.created` and `tagAttachment.deleted` have handlers without production emitters.
- Field/model-specific trigger narrowing and hydration of only the affected rule paths are pending.
- The page that shows the rule editor, and a last-active timestamp
  on `CustomerRelationship` (the TODO in `packages/db/prisma/schema/customerRelationship.prisma`) remain separate work.
- A segment's member page, where an owner sets members by hand. Its words are settled (Aron, 2026-12-24):
  the menu says **Always include**, **Always exclude** and **Use the rule**; the badges say **Always
  included** and **Always excluded**, with none when the rule decides. "Stays in this segment even if they
  stop matching the rule." "Stays out of this segment even if they match the rule."
- Whether `customerRelationshipLens` should become a general customer lens is an unresolved design question.
- Feature flags and flag-selected email variants are not implemented.

## Source map

- `packages/db/prisma/schema/segment.prisma`, `segmentMember.prisma`: data model.
- `apps/api/src/modules/customerRelationship/lib/lenses/`: the static lenses, `customerRelationshipLens` (vocabulary
  and ownership scope) and `customerRelationshipsByIdLens` (the rows a reconcile hydrates).
- `apps/api/src/modules/segment/lib/segmentRuleLens.ts`: what a segment's rule may read.
- `apps/api/src/modules/segment/`: routes, services, trigger registry and tests.
- `apps/api/src/jobs/handlers/`: segment reconciliation jobs.
- `apps/web/app/config/nav/features/segments.ts`, `apps/web/app/routes/_authenticated/segments/`:
  sidebar and child routes.
- `packages/ui/src/pages/SegmentsPage.tsx`: owned and membership views.

Decision history and remaining design work: [FEAT-021](../../tickets/FEAT-021-segments.md).
