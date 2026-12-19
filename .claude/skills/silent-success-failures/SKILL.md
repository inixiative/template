---
name: silent-success-failures
description: Review a Template change for code that reports success while dropping work, hiding errors or accepting the wrong actor.
---

# Silent success failures

Start with the promised outcome. Follow one concrete input from the caller through validation,
permissions, storage and response to the observable effect. Check the failure path too.
Use the same scope as [cleanup-scan](../cleanup-scan/SKILL.md), including new files.

1. **HTTP failure.** Return a 403 from a save. A success toast or cleared editor means the client missed the error. Verify the typed API client failure path.
2. **Partial object.** Trace an absent optional relation through every branch. A missing organization must never widen a filter or produce a second unguarded dereference.
3. **Schema loss.** Round-trip a new field through the route schemas and generated client. Distinguish intentional lens narrowing from a field silently stripped by validation.
4. **Pagination.** Put a matching project just beyond the first page. An operation promising all projects must reach it. A page renderer only owes the requested page.
5. **Deletion scope.** Exercise both deleted and not-deleted records. Use the database's default scope and the explicit `withDeleted` path where the operation requires both.
6. **Accidental defaults.** Supply a non-default role and check the saved row. A request that dropped the role can appear correct in a fixture using the schema default.
7. **Divergent copies.** Repeat the failed input through a second entry point, such as a worker. Verify that both callers surface the same failure.
8. **Actor identity.** Send a different user ID in the request. The effective actor comes from the authenticated context. A target ID is never proof of authority.
9. **Swallowed failure.** Force a handler rejection. A returned error object can count as a successful job and suppress retries. Verify the caller observes failure through its established error contract.

Report the file and line, a minimal input, the observed and expected outcomes, and the smallest
regression test. Separate unverified risks from reproduced failures. For a clean pass, name the
cases exercised and any paths that were out of scope.
