# COMM-021: Email editor bottom Insert Palette

**Status**: 📋 Planned
**Priority**: Medium
**Created**: 2026-12-28
**Updated**: 2027-01-01

## Problem

`EmailTemplateEditor` currently exposes two flat dropdown inserters (`Insert variable` and `Insert each block`) built directly on top of top-level `lensScopeSurface(lens)`, and `EmailComponentEditor` has no authoring inserter at all. While flat inserters keep top-level variable and `each` block insertion simple, authors still have to hand-write `{{#if rule={...}}}`, `{{else if rule={...}}}`, `{{else}}`, inner `each` variables (`{{<binding>.<field>}}`), nested `{{#each}}` blocks, `{{#component:<slug>}}` references, and `{{#slot:<name>:default}}` blocks.

What can be inserted validly depends on where the caret currently sits in the editor: inside an `{{#each}}` block, the `each` binding's own fields and nested arrays come into scope; inside an `{{#if}}` block, `else if` and `else` branches become valid; and inside a component definition (`EmailComponentEditor`), `slot` definitions are valid while template-level lens bindings are not fixed to a single template.

## Scope

### 1. Cursor-position block locator (`locateEmailBlocksAt`)
- Add a pure locator helper `locateEmailBlocksAt(content, offset)` built on `packages/email`'s existing block parsers (`visitTemplateBlocks`, `parseIfBlock`, `parseEachBlock` in `packages/email/src/render/conditionParser/` and `parseBlocks` in `packages/email/src/render/parseBlocks.ts`) and expose it from `packages/email/src/render/authoring.ts` (or a browser-safe shared authoring module).
- Given the editor text and caret offset, return the enclosing block stack at the cursor:
  - **Enclosing `each` blocks**: ordered outer-to-inner with each block's resolved lens path (`at`), `as=` binding name, and optional `index=` binding name, so the UI can resolve inner scope surfaces (`lensScopeSurface(lens, { at })`), offer inner `each` variables and nested arrays, and avoid colliding with taken binding names.
  - **Enclosing `if` block**: active branch index and whether the block already contains an `{{else}}` branch, so the palette only enables `else if` / `else` when the caret is inside an `{{#if}}` block (and hides `else` when one already exists).
  - **Enclosing `component` / `slot` nodes**: active component ref or slot so slot overrides can be inserted inside a `{{#component:<slug>}}` block and invalid nesting is avoided.
- Tolerate partially typed or unbalanced drafts while the author is actively editing (using `visitTemplateBlocks`'s `unterminated` handling and safe recovery around unclosed tags).

### 2. Bottom Insert Palette (`EmailTemplateEditor` & `EmailComponentEditor`)
- Replace the top flat inserters in `EmailTemplateEditor` with a cursor-aware bottom **Insert Palette** shared with `EmailComponentEditor`, adapting its available items to the active editor mode and `locateEmailBlocksAt(content, offset)`:
  - **Insert value** group (gated on `@template/email` `{{value}}` / `{{categorize}}` tokens and `#491` `ValueExpressionBuilder` / `CategorizationBuilder`):
    - **`variable`**: flat searchable picker combining top-level `lensScopeSurface(lens).values` with values from every enclosing `each` block binding (`{{<binding>.<field>}}`), inserting at the active caret.
    - **`datetime`**: inserts `{{datetime <target> [offset={...}] [format="..."] [tz=<TimeZone>]}}` for date/time formatting.
    - **`expression`**: opens `ValueExpressionBuilder` (`packages/ui/src/components/rules/value/ValueExpressionBuilder.tsx`) anchored on the template lens (scoped to enclosing `each` bindings) and inserts `{{value <json> [join="..."]}}`.
    - **`categorization`**: opens `CategorizationBuilder` (`packages/ui/src/components/rules/categorization/CategorizationBuilder.tsx`) anchored on the template lens (scoped to enclosing `each` bindings) and inserts `{{categorize <json> [join="..."]}}`.
  - **`if` / `else if` / `else`**:
    - `if`: opens `RuleBuilder` (`packages/ui/src/components/rules/condition/RuleBuilder.tsx`) anchored on the template lens (`source`, `sourceValues`, and `decoration` facets/presets — scoped to the enclosing `each` block when inside an `{{#each}}`) and inserts `{{#if rule={...}}}\n  \n{{/if}}` with the caret inside the body.
    - `else if` / `else`: shown only when the cursor is inside an `{{#if}}` block; `else if` opens `RuleBuilder` to insert `{{else if rule={...}}}\n  `, and `else` inserts `{{else}}\n  ` (disabled/hidden if the block already has an `else` branch).
  - **`each`**: picks an array relation from top-level or enclosing-`each` `lensScopeSurface(lens, { at }).loops`, with an editable `as=` binding name defaulting from singular lowercase-kebab `kebabCase(array.relation.modelName) || 'item'` (validated against `isValidBindingIdentifier`, `RESERVED_BINDING_NAMES`, and enclosing `each` bindings) and optional `filter` rule via `RuleBuilder`, inserting `{{#each <path> as=<binding>}}\n  \n{{/each}}` with the caret placed inside.
  - **`component`**: picks from `EmailComponent` slugs available at the author's cascade tier (excluding slugs that would create a cycle in `EmailComponentEditor`) and inserts `{{#component:<slug>}}{{/component:<slug>}}`.
  - **`slot`**: shown **only inside component definitions** (`EmailComponentEditor`, never `EmailTemplateEditor`), inserting `{{#slot:<name>:default}}\n  \n{{/slot:<name>}}` (or an override slot inside a `{{#component:<slug>}}` ref).

## Related
- [COMM-012](./COMM-012-adhoc-templates-projection-and-lens.md) (headless authoring primitives & palette design notes)
- [COMM-020](./COMM-020-email-outbox-and-member-scoping.md) (email outbox and member-scoped views)
- `packages/ui/src/components/email/EmailTemplateEditor.tsx`
- `packages/ui/src/components/email/EmailComponentEditor.tsx`
- `packages/ui/src/components/email/EmailVariablePicker.tsx`
- `packages/ui/src/components/rules/condition/RuleBuilder.tsx`
- `packages/ui/src/components/rules/value/ValueExpressionBuilder.tsx`
- `packages/ui/src/components/rules/categorization/CategorizationBuilder.tsx`
- `packages/email/src/render/conditionParser/visitTemplateBlocks.ts`
- `packages/email/src/render/parseBlocks.ts`
