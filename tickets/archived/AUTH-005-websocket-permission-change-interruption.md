# AUTH-005: Interrupt WebSocket subscriptions on permission changes

**Status**: ✅ Done ([PR #390](https://github.com/inixiative/template/pull/390))
**Assignee**: Unassigned
**Priority**: Low
**Created**: 2026-09-27
**Updated**: 2026-12-20

## Overview

When someone's access may have changed, every API instance re-authorizes the affected open subscriptions right away and rejects the ones that fail. The 45-second periodic re-authorization stays as the backstop. See [When access changes](../../docs/claude/WEBSOCKETS.md#when-access-changes).

## Definition of Done

- [x] Relevant membership, role, session, and token mutations invalidate affected subscriptions after commit; rollbacks do not.
- [x] Invalidation reaches all socket-holding instances, including mutations originating in workers.
- [x] Revoked subscriptions stop receiving payloads; re-open checks current route authorization.
- [x] Tests use real mutations with cache and invalidation hooks registered, including multi-instance delivery and an open/revoke race.
- [x] Document authorization lifetime and any remaining delivery window.

## Coordination

- [GitHub issue #126](https://github.com/inixiative/template/issues/126) is the external tracker.
