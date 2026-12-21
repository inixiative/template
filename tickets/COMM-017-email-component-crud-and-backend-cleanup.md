# COMM-017: EmailComponent direct CRUD and post-#363 backend cleanup

**Status**: 📋 Ready to build (immediate follow-up PR to [#363](https://github.com/inixiative/template/pull/363))
**Assignee**: TBD
**Priority**: High (completes the headless email backend before the frontend builder lands)
**Created**: 2026-12-21
**Updated**: 2026-12-21

## Problem

PR #363 landed the headless `EmailTemplate` authoring API, preflight, and lens routes, and wired ReBAC rules plus `tenantPermissionRulesLens` for `db:EmailComponent`, but left `EmailComponent` writable only indirectly via inline `{{#component:slug}}...{{/component:slug}}` blocks inside an `EmailTemplate` save. Several backend improvements from Zealot's email work also remain to port.

## Scope (follow-up PR)

1. **Direct `EmailComponent` CRUD routes (port of Zealot `ZLT-3284`):**
   - Polymorphic owner routes following `template`'s `EmailTemplate` pattern (`submodelPermission: 'read'` / `'create'` and `permission: 'read'` / `'manage'`):
     - `GET /api/v1/{me,organization/{id},space/{id}}/emailComponents` (owner cascade library tagged `own | inherited`)
     - `POST /api/v1/{me,organization/{id},space/{id}}/emailComponents`
     - `GET / PATCH / DELETE /api/v1/emailComponent/{id}`
     - `GET / POST / PATCH / DELETE /api/admin/emailComponent` (`default` / `admin` / any polymorphic owner via `polymorphicBodyRefinement`)
     - Optional static `GET /api/v1/emailComponent/info` (`public: true`) if useful alongside `emailTemplate/info`.
   - **Dependent-template validation on component edit:** re-validate affected dependent templates before saving a component change (`validateDependents` / Zealot `assertEmailComponentDependentsPass`), refusing edits that break dependents with 422.
   - **Delete impact reporting:** return `{ degradedTemplateCount, unshadowedTemplateCount }` when tombstoning a component (mirroring Zealot `emailComponentDelete`), respecting `template`'s multi-tier owner cascade (`User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`, `default`, `admin`).
2. **Delete local `walkConditionTree` (`ZLT-3955` / Zealot #4030):**
   - Replace all 5 callers of `packages/email/src/rules/walkConditionTree.ts` with `@inixiative/json-rules`'s `foldConditionTree`, and delete `walkConditionTree.ts`.
3. **Dry-run save validator (`validateEmailTemplateSave`, `ZLT-7349` / Zealot #3960):**
   - Split `saveEmailTemplate` / `saveComponents` into a validation half and a write half so preview, tests, and any future AI authoring caller can run Save's exact checks without writing to Postgres.
4. **Owner-cascade override counting on admin template delete (`ZLT-5920` / Zealot #4028):**
   - Count tenant overrides through the owner cascade (never a hand-written owner filter) when checking/reporting admin or default template deletion impact.
5. **Dropped-email alerting (`ZLT-7682` / Zealot #4150, optional):**
   - Decide with Aron whether to include an error-reporter/alert hook whenever a send is dropped instead of delivered.

## Related

- [COMM-001](./COMM-001-email-system.md) (email system & authoring engine)
- [COMM-018](./COMM-018-scheduled-send-digest-fill-rules.md) (scheduled-send digest flow — deferred stub)
- PR #363 (merged headless `EmailTemplate` backend), Draft PR #377 (`feat/email-builder-ui`)
- Zealot references: `ZLT-3284` (`apps/api/src/modules/emailComponent/`, `apps/api/src/modules/admin/emailComponent/`), `ZLT-3955` (#4030), `ZLT-7349` (#3960), `ZLT-5920` (#4028), `ZLT-7682` (#4150)
