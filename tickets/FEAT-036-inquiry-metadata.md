# FEAT-036: `Inquiry.metadata`, written only by services

**Status:** 🆕 Not Started · **Line:** FEAT · **Priority:** Low · **Related:** Zealot ZLT-7217 (signup-rule applications as `applyToBrand` inquiries), Organized Play API `Inquiry.metadata`

## Why

An inquiry holds what was asked (`content`) and what was answered (`resolution`). Some facts are about the inquiry itself and fit neither:

- **Who decided.** Zealot's signup rules decide applications in a job, which creates the inquiry, sends it and resolves it. Today "a rule decided this" is read from the audit log: the resolve row's actor is the job (`actorJobName`). A list that filters or badges "decided by rule X" would have to join the audit log for every row.
- **Parent and child inquiries.** One proposal for Zealot applications carries the Welcome submission as a sub-object created after approval. Organized Play links child inquiries to a parent through `metadata.parentInquiryId`.
- **Notice context.** Organized Play's approved, denied and received emails read `metadata.preferredContactLanguage` and send to `metadata.user`.

Aron, 2026-12-01: "audit log is probably easier for now. Maybe make a ticket for Meta if we need it." Build this when a screen or a query needs one of these facts without joining the audit log.

## Proposed scope

1. `Inquiry.metadata Json @default("{}")` beside `content` and `resolution`.
2. **Only services write it.** `createInquiry`, `sendInquiry` and `resolveInquiry` take `metadata` as a server-side argument, merged into the stored column. No route body reaches it, so a requester cannot write "decided by rule" into their own resolution. This differs from Organized Play, where `mergeInquiryObject` merges `body.metadata` from the request.
3. A typed schema per known key (`decidedBy`, `parentInquiryId`), not an open record.
4. Read: returned on the inquiry response like `content` and `resolution`.
5. Index only what a list filters on (Postgres GIN in template and Kingdom; a generated column in Zealot, which runs MySQL).

## Not in scope

Moving facts the audit log already records into `metadata` for their own sake. The audit log stays the record of who did what; `metadata` is for facts a screen reads directly.
