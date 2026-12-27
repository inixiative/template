# COMM-001: Email System

**Status**: In progress. The delivery pipeline, authoring API and email log are in place. The visual email builder is the next priority.
**Assignee**: TBD
**Priority**: High
**Created**: 2026-02-06
**Updated**: 2026-12-26

---

## Current state

The next milestone is a complete edit cycle. An author opens an inherited template, changes a component or condition, sees what the change affects, previews it with representative data and saves it. The editor should show the same findings the API returns on save.

| Shipped work | What the editor can use |
|---|---|
| [Template authoring](https://github.com/inixiative/template/pull/363) | Owner-scoped templates, lenses, preview and preflight findings |
| [Component authoring](./archived/COMM-017-email-component-crud-and-backend-cleanup.md) | Hydrated bodies, component CRUD, dependency checks and validation without writing |
| [Rule renderer](https://github.com/inixiative/template/pull/364) and [presets](https://github.com/inixiative/template/pull/437) | Select conditions from the template lens and reuse the existing rule editor |
| [Email log](https://github.com/inixiative/template/pull/444) | A read-only superadmin view of queued messages |

The [communications guide](../docs/claude/COMMUNICATIONS.md) describes MJML rendering, sender and recipient resolution, delivery and the four lens roots. [#377](https://github.com/inixiative/template/pull/377) closed as a draft. Check any useful editor helpers there against the merged APIs.

The [loop design](./archived/COMM-010-each-loops-per-block-identifier.md) describes the remaining UI. Inside a loop, the field picker and filter editor need to agree on the item in scope. Test a nested loop with a filter on the inner item and a reference to its parent.

## Further work

- Review standard template coverage across verification, password reset, invitations and welcome messages.
- Track opens, clicks and bounces and expose recipient preferences.
- Review per-tenant delivery provider selection and locale fallback against the current delivery pipeline.

## Deferred — documented, not built

- **Subtenancy brand lock.** An org setting `spaceEmailPolicy: free | locked` (+
  the locked/required component slugs), enforced server-side: on `locked`,
  `fetchComponentsThroughOwnerCascade` stops letting a Space override the locked slugs, and save/render
  requires or auto-injects them. The *mechanism* (org component + `inheritToSpaces`
  + cascade) already exists; only the lock/enforcement is missing. The [settings primitive](./archived/FEAT-026-settings-primitive.md) now exists. Revisit how an organization specifies its policy when this work resumes.
- **Feature-flag-gated additive lens grants.** Entitlement/module ownership
  stitches extra `data` fields into the lens (FF is the gating mechanism). The
  base lens stays static + superadmin-authored; grants layer on later.
- **Predicate-composited authoring surfaces** — explicitly *not* pursued: a
  predicate-dependent surface has no stable contract to validate rules against.
  Content variation belongs in the conditional blocks (which already exist), not
  in surface composition.

## Related tickets

- [Rule builder](./INFRA-002-rules-builder.md) and [builder surface](./INFRA-017-builder-surface.md)
- [Email validation](./COMM-002-email-validation.md) and [notifications](./FEAT-012-notifications.md)
