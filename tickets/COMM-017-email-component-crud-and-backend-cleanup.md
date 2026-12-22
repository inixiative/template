# COMM-017: EmailComponent direct CRUD, hydrated reads, pre-delete impact, and dry-run save

**Status**: 🚧 In progress (immediate follow-up PR to [#363](https://github.com/inixiative/template/pull/363))
**Assignee**: TBD
**Priority**: High (completes the headless email backend before the frontend canvas UI lands)
**Created**: 2026-12-21
**Updated**: 2026-12-21

## Problem

PR #363 landed the headless `EmailTemplate` authoring API, preflight, and lens routes, and wired ReBAC rules plus `tenantPermissionRulesLens` for `db:EmailComponent`, but left four backend gaps to close before the frontend email canvas lands:
1. `EmailComponent` rows are only writable indirectly via inline `{{#component:slug}}...{{/component:slug}}` blocks inside an `EmailTemplate` save — no direct component CRUD routes exist.
2. Reading an `EmailTemplate` returns stored scalar MJML (with component bodies stripped), whereas the system decomposes on write and should return hydrated MJML on read.
3. Component/template deletion has no pre-delete impact endpoint, and `validateDependents` only checks templates owned at the edited tier (missing inherited templates rendered in a Space's scope when a Space overrides a shared component like `footer`).
4. Template save checks aren't yet callable as a no-write dry run (`validateEmailTemplateSave`).

## Scope (this follow-up PR)

1. **Direct `EmailComponent` CRUD routes (port of Zealot `ZLT-3284` to `template`'s polymorphic owner model):**
   - `GET /api/v1/{me,organization/{id},space/{id}}/emailComponents` (`submodelPermission: 'read'`, owner cascade library returning scalar rows with `ownerModel` and FKs)
   - `POST /api/v1/{me,organization/{id},space/{id}}/emailComponents` (`submodelPermission: 'create'`, 409 on not-deleted duplicate; revives tombstoned natural key in place)
   - `GET / PATCH / DELETE /api/v1/emailComponent/{id}` (`permission: 'read'` / `'manage'`, `DELETE` returns `204`)
   - `GET / POST / PATCH / DELETE /api/admin/emailComponent` (`admin: true`, `polymorphicBodyRefinement` on writes)
   - Reuse `saveComponents`, `withOwnerLock(polymorphicOwnerIdentity(...), 'email')`, `validateEmailComponentWritePermissions`, and existing `db:EmailComponent` ReBAC rules (plus `EmailComponent` reflection parity tests in `packages/permissions/src/rebac/reflection.test.ts`).
   - Member tiers (`OrganizationUser` / `SpaceUser`) stay admin-only for now, symmetric with `EmailTemplate`.
2. **Dependent validation across inherited templates in the editing scope:**
   - When a tier (e.g. a `Space`) edits a component override (e.g. `footer`), validate both templates owned at that tier and templates inherited into that tier (e.g. an `Organization` template with `inheritToSpaces: true` or a `default` template) rendered in the editing owner's scope.
   - Treat `inheritToSpaces: true → false` on an `Organization` component as removing it from its Spaces' view.
3. **Hydrated reads on `EmailTemplate` (and nested `EmailComponent`):**
   - Because writes decompose `{{#component:slug}}...{{/component:slug}}` into separate `EmailComponent` rows, reads re-hydrate MJML with resolved component bodies for the caller's/row's owner scope so editors and API consumers receive the complete document without re-assembling components client-side.
4. **Pre-delete impact reads (`204` stays on `DELETE`):**
   - Keep `DELETE /api/v1/emailTemplate/{id}` and `DELETE /api/v1/emailComponent/{id}` returning `204 No Content`.
   - Expose pre-delete impact reads (`GET /api/v1/emailComponent/{id}/deleteImpact` and `GET /api/v1/emailTemplate/{id}/deleteImpact`, plus admin equivalents if needed) so UI confirm dialogs can inspect impact *before* deleting:
     - For components: count affected templates across the inverse owner cascade (`fallbackTemplateCount` vs `degradedTemplateCount`, checking that any fallback actually composes cleanly rather than hiding missing children or dropping unconditional unsubscribe).
     - For templates: count downstream tenant overrides via the owner cascade (`overrideTemplateCount`), never a hand-written owner filter (Zealot `ZLT-5920` / #4028).
5. **Dry-run save validator (`validateEmailTemplateSave`, `ZLT-7349` / Zealot #3960):**
   - Split `saveEmailTemplate` / `saveComponents` into a no-write validation half and a write half so save, preview, tests, and any future AI author run the exact same checks without writing to Postgres.

## Explicitly out of scope (separate follow-ups)

- **Delete local `walkConditionTree` (`packages/email/src/rules/walkConditionTree.ts`):** `@inixiative/json-rules` already owns `src/traverse.ts` (`visitCondition` / `mapCondition`, `VERBS.md` forbids descent elsewhere); Zealot's `foldConditionTree` is Zealot-only. Export `visitCondition` from `@inixiative/json-rules`, publish through the release train, then delete `walkConditionTree.ts` in its own small PR.
- **Dropped-email alerting (`ZLT-7682` / Zealot #4150):** Zealot's commit is New Relic / `platformAlertRules` seeds; `template`'s `deliverEmailMessage.ts` already records `suppressed` / `undeliverable` / `failed` with `reasonCode`. Handle as a separate observability call.
- **AI email authoring:** tracked in [COMM-019](./COMM-019-ai-email-authoring.md) (`template` stays zero-LLM for now).
- **Scheduled-send digest fill rules:** tracked in [COMM-018](./COMM-018-scheduled-send-digest-fill-rules.md).

## Related

- [COMM-001](./COMM-001-email-system.md) (email system & authoring engine)
- [COMM-018](./COMM-018-scheduled-send-digest-fill-rules.md) (scheduled-send digest flow — stub)
- [COMM-019](./COMM-019-ai-email-authoring.md) (AI email authoring — deferred stub)
- PR #363 (merged headless `EmailTemplate` backend), closed Draft PR #377 (`feat/email-builder-ui` quarry)
- Zealot references: `ZLT-3284`, `ZLT-7349` (#3960), `ZLT-5920` (#4028)
