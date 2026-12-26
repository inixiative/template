# FEAT-016: Inquiry Lineage, Nesting & Metadata

**Status**: 🆕 Not Started
**Assignee**: TBD
**Priority**: Medium
**Created**: 2026-03-04
**Updated**: 2026-12-26

---

## Overview

Extend the inquiry system to support lineage tracking, nested/child inquiries, and contextual metadata. Useful for migrations that spawn inquiries, inquiries that trigger follow-up inquiries on resolution, and any case where knowing the origin or parent of an inquiry matters.

---

## Open Questions (figure out before implementing)

### 1. `parentInquiryId` direct relation vs. `metadata` JSON — or both?

**Option A: Direct `parentInquiryId` FK**
- Explicit, queryable, enforced by DB
- Can traverse chains: `inquiry → parent → grandparent`
- Works well for "resolution spawned a child inquiry" (e.g. `transferSpace` approval creates a new `inviteOrganizationUser`)
- Can enforce constraints (e.g. can't resolve child before parent)

**Option B: `metadata` JSON (like Carde)**
- Flexible, no schema migration needed per new use case
- Good for "soft" context: `{ migratedFrom: 'v1_invite_id', batchId: 'xyz' }`
- Doesn't enforce referential integrity
- Harder to query efficiently

**Option C: Both**
- `parentInquiryId` for structural parent/child relationships
- `metadata` for loose contextual data (origin system, batch, migration ref, etc.)
- More surface area but separates concerns cleanly

**Lean**: Option C is probably right — `parentInquiryId` for spawned inquiries, `metadata` for everything else. But verify against actual use cases first.

---

### 2. What spawns child inquiries?

Known cases to consider:
- **Migration** — a data migration runs and creates inquiries on behalf of existing records; needs origin context
- **Resolution side effect** — approving `transferSpace` could auto-spawn `inviteOrganizationUser` for the new owner
- **Batch creation** — a script creates N inquiries; all share a `batchId` in metadata
- **Recursive approval** — approving a high-level inquiry conditionally spawns sub-inquiries before it can fully resolve

Each of these may have different needs. Don't design for all of them at once.

---

### 3. Depth limits and circular reference protection

If `parentInquiryId` is added, need to decide:
- Max nesting depth (1 level? unlimited?)
- Whether to enforce at DB level or application level
- How to handle cycles (A → B → A)

---

### 4. Interaction with audit logs (FEAT-005)

If audit logs track all mutations, they may already cover "who created this and when". Metadata duplication may be unnecessary for purely historical tracing. But audit logs are append-only and not queryable by business context — metadata on the inquiry itself is more useful for runtime logic.

---

### 5. How does this interact with `handleApprove`?

Currently `handleApprove(c, inquiry, content, response)` runs side effects and returns partial resolution data. If approval should spawn a child inquiry, the handler would need:
- Access to context (userId, source org, etc.) — currently not available in `handleApprove`
- A way to set `parentInquiryId` on the spawned inquiry

This is an architectural touch point — don't extend `handleApprove` signature without considering the broader impact.

---

## Likely Schema Changes

```prisma
model Inquiry {
  // ... existing fields ...

  // Lineage
  parentInquiryId String?
  parentInquiry   Inquiry?  @relation("InquiryChildren", fields: [parentInquiryId], references: [id])
  childInquiries  Inquiry[] @relation("InquiryChildren")

  // Loose context / origin data
  metadata        Json?     @default("{}")
  // e.g. { migratedFrom: 'old_id', batchId: 'abc', origin: 'migration_v2' }
}
```

---

## Automatic resolution

[Sending an inquiry](../apps/api/src/modules/inquiry/services/sendInquiry.ts) already calls the type’s optional `autoResolve(c, inquiry)` hook after the inquiry becomes `sent`. The hook can leave it for review, approve, deny, request changes or cancel. The [send tests](../apps/api/src/modules/inquiry/tests/routes/inquirySend.test.ts) exercise the hook. No registered type currently implements it.

**Open option.** A type could evaluate an `@inixiative/json-rules` condition against the facts it exposes. For example, an organization could allow automatic approval for a request the sender already has permission to resolve. Check the existing `resolve` permission for that case. Leave unmatched requests for review. Decide who can configure the policy and which facts it may read before enabling it.

The decision and the [action taken on approval](./FEAT-023-typed-inquiry-actions.md) are separate. The usual send checks, response validation and resolution handlers still apply.

---

## Handler Registry: Remove `as unknown as` Cast

The handler registry currently uses `as unknown as InquiryService` to paper over a type mismatch between each handler's concrete generics and the widened registry map type. This means the registry loses per-handler type inference — content and resolution types are erased to `Record<string, unknown>`.

**Goal**: tighten `InquiryService` generic constraints so the registry map entries infer correctly without the cast. Each handler should remain fully typed end-to-end from `contentSchema` through `handleApprove`.

Likely approach: a `makeInquiryHandler` helper that preserves inference at definition site — zero runtime cost, no cast needed in the registry.

```ts
export const makeInquiryHandler = <TContent, TResolution, TResolutionInput>(
  handler: InquiryService<TContent, TResolution, TResolutionInput>
) => handler;
```

Each handler wraps in `makeInquiryHandler({ ... })` — but this alone isn't enough if the registry is still `Record<InquiryType, InquiryService>` (that widens everything again).

Also need the registry typed via a mapped type + `satisfies` to keep keys exhaustive and per-key generics intact:

```ts
const inquiryServices = { ... } satisfies Record<InquiryType, InquiryService<any, any, any>>;
```

With both changes, `as unknown as` can be removed and inference flows end-to-end from `contentSchema` through `handleApprove`.

---

## Related

- **FEAT-001**: Inquiry system (core) — this extends it
- **FEAT-005**: Audit logs — overlaps with lineage for history tracking; clarify boundary
- **FEAT-002**: Notes — notes attached to inquiries may reduce need for metadata

---

_Stub ticket — capture ideas, decide approach when a concrete use case is being implemented._

## Permissions inconsistency to fix with inquiries (from #221 review, 2026-10-26)

Inviting someone as admin requires `own` on the organization (the `inviteOrganizationUser` `send` arm reads `content.role` against the high roles), while member role writes let an admin make an admin (manage at the tenant and hold the role you set). So "invite as member, then promote to admin" succeeds where "invite as admin" fails. Align the invite rule with role writes when inquiries are reworked.
