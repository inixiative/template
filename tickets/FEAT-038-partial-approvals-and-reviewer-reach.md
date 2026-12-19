# FEAT-038: Partial Approvals and Reviewer Reach

**Status**: 📋 Backlog
**Priority**: Low
**Related**: `Inquiry` (`docs/claude/INQUIRIES.md`, *Asking to change a record's entitlements*), [FEAT-023: Typed Inquiry Actions](./FEAT-023-typed-inquiry-actions.md), [FEAT-028: Inquiry Lifecycle as Transitions](./FEAT-028-inquiry-lifecycle-as-transitions.md), [FEAT-036: Inquiry Metadata](./FEAT-036-inquiry-metadata.md)
**Created**: 2026-12-18

---

## The problem

An approval of a grant-carrying inquiry (`changeEntitlements` here; `signetRequest` and `registerIntegration` in Kingdom) is a whole copy the approver sends back, narrower or wider than asked. Only the copy is checked: each entry goes through the ordinary grant check when it is written, and nothing is computed against the request (Aron, 2026-11-15).

That keeps access safe. It leaves two things unsaid:

1. **The reviewer cannot see what they cannot grant.** They find out by approving and getting the writer's 403. A reviewer who sees that an asked item is out of their reach can leave the request open for someone who has it, instead of denying it or handing back less.
2. **"Approved" hides a stripped item.** A request for `{special, ordinary}` approved with `{ordinary}` reads the same as a full approval. The requester has to compare `content` with `resolution` to notice, and asking again gets the same answer.

Aron, 2026-12-18: "if you ask for something very special and I'm not able to grant it to you, just keep giving you something not special. At some point, that's very annoying." On showing the reviewer: "showing them the fact that the parts of this they couldn't grant might be useful on the front end."

## What is decided, and what is not

- Decided: the copy stays the only thing the grant check judges. The request does not gate approval.
- Not decided: whether someone who cannot grant an asked item should be able to deny the request. Aron was undecided on 2026-12-18. A denial by someone with no authority over the item closes a request its real authority never saw; refusing both approval and denial can leave a request nobody can answer. This ticket does not settle that, and builds nothing that assumes an answer.
- Dropped: refusing `changesRequested` where the sender cannot re-send. Aron: "they would just cancel things if they can't."

## Scope

1. **Reach on the review screen.** For each entry in the request, say whether the signed-in reviewer could grant it, using the check the writer already runs (`entitlementProblem` and the grant check behind `changeEntitlements`), asked for the reviewer without writing. No second rule: the answer on screen and the 403 at approval come from the same function.
2. **Partial or full, on the resolved inquiry.** When an approval's copy leaves out something that was asked, the resolution records it, so lists and the detail view can say "approved in part".

## Primitives this uses

- Permissions: the entitlement writer's own entry and grant checks (`apps/api/src/lib/permissions/`), read-only. Why no new rule fits: the asked items are ids inside JSON `content`, not relations a `db:Inquiry` rule can walk, so the schema rule cannot answer this; the writer's check already does.
- Requests: a read of the existing inquiry, batched with the page's other reads.
- Resolution fields: computed fields returned from `handleApprove`, merged by `resolveInquiry` as today.

## Open questions

- Does reach belong on the inquiry read (a computed field per reviewer) or on its own read the review screen batches?
- Is "partial" a stored boolean, or derived wherever it is shown by comparing `content` with `resolution`?
- Kingdom's `signetRequest` and `registerIntegration` name resources by id and by kind; a by-kind ask has no fixed list to compare against.
