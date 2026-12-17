# App Events

<!-- toc:start -->

## Contents

- [Purpose and execution](#purpose-and-execution)
- [Emitting and registering events](#emitting-and-registering-events)
- [Handler and handoff contracts](#handler-and-handoff-contracts)
- [Email pipeline](#email-pipeline)
- [WebSocket handoffs](#websocket-handoffs)
- [Observe pipeline](#observe-pipeline)
- [Inquiry events](#inquiry-events)
- [Source map and pending consumers](#source-map-and-pending-consumers)

<!-- toc:end -->

## Purpose and execution

Business logic never calls email, SMS, analytics, or notification services directly; every side
effect goes through an app event. Direct calls couple every controller to every channel and put
provider outages in the request path. Nothing synchronous hits an external service.

Business write paths emit events; handlers select side effects. Email delivery runs in jobs,
WebSocket handoffs use Redis pub/sub, and observation records the event envelope. This keeps
delivery logic out of controllers and lets each consumer evolve independently.

`emitAppEvents([{ name, data }, ...])` creates one UUIDv7 envelope per emission with actor
provenance from `auditActorContext` and dispatches the whole group. Inside `db.txn()`, the group is
registered once with `db.onCommit`; outside a transaction, it is awaited immediately.
`emitAppEvent(name, data)` is the one-event call into it. An emission whose name has no
registered handler is skipped.

The group is recorded once (see [Observe pipeline](#observe-pipeline)) beside each event's handler,
through `db.parallel(tasks, { resolution: 'allSettled' })` capped at the lower of
`ConcurrencyType.appEvent` and `ConcurrencyType.db`, so a large group whose handlers open
transactions cannot exhaust the connection pool. `makeAppEvent` builds the handler: it executes each
email/WebSocket handoff and each callback of one event through its own `db.parallel(tasks, {
resolution: 'allSettled' })`. Each task gets its own database async scope. A failed task does not
prevent siblings from running; collected failures are thrown after settlement. This isolation
matters when a callback starts a transaction or runs a test-mode job inline while the observe
adapter also writes.

**Events in one `emitAppEvents` call are dispatched in no promised order.** Pass a group only when
its events do not depend on each other's order, as with the refetch messages of a segment
reconcile. Events that must be delivered in sequence (two appends to one stream) keep separate
`emitAppEvent` calls.

## Emitting and registering events

```typescript
import { emitAppEvent } from '#/appEvents';

await emitAppEvent('user.verificationRequested', {
  userId: user.id,
  verificationUrl,
});
```

Many events from one piece of work go in one call, so they are recorded with one insert instead of
one transaction each. Names may differ within the group:

```typescript
import { emitAppEvents } from '#/appEvents';

await emitAppEvents([
  {
    name: 'segment.membersAdded',
    data: { segmentId, ownerModel, ownerId, customerRelationshipIds },
  },
  {
    name: 'customerRelationship.segmentsAdded',
    data: { customerRelationshipId, customerModel, customerId, segmentIds },
  },
]);
```

## Handler and handoff contracts

```typescript
type EmailHandoff = {
  template: string;
  data: Record<string, unknown>;
};

type WSChannelsHandoff = {
  kind: 'channels';
  target: { channels: string[] };
  message: { data: Record<string, unknown> };
};

type WSStreamAppendHandoff = {
  kind: 'stream';
  target: { stream: string; userIds?: string[] };
  append: { type: string; payload: unknown };
};

type WSHandoff = WSChannelsHandoff | WSStreamAppendHandoff;

type AppEventHandlerDefinition<T> = {
  email?: (data: T) => EmailHandoff[] | null;
  websocket?: (data: T) => WSHandoff[] | null;
  cb?: Array<(data: T) => Promise<void> | void>;
};
```

There is no per-handler `observe` selector: the complete envelope is always sent to the
observe registry. Sender, recipients and delivery policy are defined by the email registry,
not supplied as `to`/`cc`/`bcc` on an event's email handoff.

## Email pipeline

`deliverEmailHandoffs` enqueues `planEmailDeliveries` with the template, event name and binding data,
using a deterministic planner job ID. The registry entry in `apps/api/src/lib/email/emailTemplateRegistry.ts`
defines the entity lens, sender, recipient rules, data lens and render policy.

The planner resolves entity/sender/template ownership, hydrates recipients through the
owner-scoped recipient lens, and creates or reuses a `CommunicationLog` row per recipient
using its idempotency key. It then enqueues `deliverEmail`. Delivery evaluates the template and
its component versions, applies contact preferences and address verification, renders and
sends, and records the result. See [COMMUNICATIONS.md](COMMUNICATIONS.md#planner-planemaildeliveries)
for the complete planner/delivery and degraded-rule behavior.

## WebSocket handoffs

Channel-targeted example, from `segmentMembersAdded`:

```typescript
websocket: (data) => [{
  target: { channels: [WS_CHANNELS.segmentReadManySegmentMembers.name(data.segmentId)] },
  message: { data: refetchQueryEvent({ _id: 'segmentReadManySegmentMembers', path: { id: data.segmentId } }) },
}],
```

`deliverWSHandoffs` sends a message handoff through `sendToChannel`, and a
stream handoff through `appendToStream`. The frontend handles query-refetch hints and
data-stream actions. New payload kinds require their own consumer and recovery design.
Subscription and stream-open checks use the underlying authorized route; see
[WEBSOCKETS.md](WEBSOCKETS.md).

Stream handoffs are never built by hand. `streamAppendHandoff` (`apps/api/src/appEvents/streamAppendHandoff.ts`)
takes a shared stream definition, its params, an op and a payload. The op must be one the
definition's kind defines (`list`: `upsert`, `remove`; `log`: `append`), the payload is typed by
that op, and the options argument carries `revive` (upserts only: may restore a removed row) and,
for a `perRecipient` definition, the required recipient `userIds`. An upsert row must come from
`parseRowWithRouteResponseSchema(route, value)`, which parses it with the route's own `responseSchema` exactly as the
route's response is. From the
contact handlers (the scaffolding example stream):

```typescript
websocket: ({ contact }) => organizationContactRemove(contact),

// organizationContactRemove:
streamAppendHandoff(STREAM_DEFINITIONS.organizationReadManyContacts, { id: contact.organizationId }, 'remove', {
  id: contact.id,
});
```

A `shared` stream's append goes to every connection holding the stream, so it has to match the
shape of the route's response for every caller. `appendToStream` publishes each stream's appends
through a per-stream `makeSerializedQueue`, so one instance emits them in order. See
[WEBSOCKETS.md](WEBSOCKETS.md#data-streams).

Revoking access (membership, role or token removal) does not yet emit an app event that closes
streams immediately; the periodic re-authorization in
[WEBSOCKETS.md](WEBSOCKETS.md#authorization-and-re-authorization) closes them within one
interval.

Segments also publish member-side `customerRelationship.segmentsAdded` / `customerRelationship.segmentsRemoved`
events. For User customers those target the user's sockets with a membership-query refetch.
See [SEGMENTS.md](SEGMENTS.md#events-and-email-integration).

## Observe pipeline

The envelope contains `id`, `name`, `actor` and `data`. `emitAppEvents` broadcasts the group's
envelopes through `observeRegistry` to the structured log and database adapters; an adapter's
`record` takes the whole group. The database adapter inserts the group's `AppEvent` rows with one
`createManyAndReturn` and `skipDuplicates`, so recording a group costs one transaction however many
events it holds, and recording the same envelope twice leaves one row. The rows of a group land or
fail together: one event whose payload the database rejects loses the rows of every event emitted
with it. This is idempotent, best-effort observation, not a durable retry queue. The event ID
encodes emit time; observation is not a separate BullMQ job.

## Inquiry events

`apps/api/src/appEvents/handlers/inquiry/inquiryAppEvents.ts` generates all five lifecycle events (`<type>.sent`,
`<type>.approved`, `<type>.denied`, `<type>.changesRequested`, `<type>.canceled`) for every
`InquiryType` in the Prisma enum, always including the `inquiryRead` WebSocket refetch handoff.
`sendInquiry`, `resolveInquiry`, and `cancelInquiry` emit `${type}.${status}` unconditionally inside
the inquiry transaction after the single status update and re-read, so commit deferral keeps side
effects atomic with the status transition. There is no per-service `appEvents` map and no generic
`inquiry.sent` / `inquiry.resolved` / `inquiry.canceled` dispatcher. Transitions that add emails or
other side effects register an additive `AppEventHandlerDefinition` in `inquiryAppEventAdditions` —
for example, `inviteOrganizationUser.sent` adds `inquiry-invite-organization-user` with
`{ inquiryId }` bindings while keeping the default `inquiryRead` refetch automatically.

## Source map and pending consumers

- `apps/api/src/appEvents/emitAppEvents.ts`: typed group emit, actor envelopes, observation and commit deferral.
- `apps/api/src/appEvents/emit.ts`: the one-event call into `emitAppEvents`.
- `apps/api/src/appEvents/makeAppEvent.ts`: per-event task isolation.
- `packages/shared/src/utils/throwIfFailures.ts`: failure aggregation, shared with `db.onCommit` and the adapter broadcast registry.
- `apps/api/src/appEvents/types.ts`: envelope, handoffs and handler definition.
- `apps/api/src/appEvents/channels/`: email and WebSocket delivery bridges.
- `apps/api/src/appEvents/handlers/`: business-event handlers and the registry.
- `apps/api/src/lib/observe.ts`: observation adapters.
- `apps/api/src/jobs/handlers/planEmailDeliveries.ts`, `deliverEmail.ts`: email planner and delivery.

Feature flags and persisted in-app notifications remain future consumers. Registering an event
handler does not prove that a business writer emits the event; the Segments documentation
lists the reconciliation events still waiting for production write paths.
