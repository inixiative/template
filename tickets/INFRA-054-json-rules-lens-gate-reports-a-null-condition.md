# INFRA-054 — json-rules: the lens gate reports a null condition node

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Low · **Related:** json-rules #72 / 4.9.1

## Context

json-rules 4.9.1 made every rail throw `Condition must be a boolean or object` for a `null` (or any
non-object) condition node, and `validateRule` reports it as `invalid_condition`. The lens gate does
not: `validateRuleInLens` returns `ok: true` for `null`, `{ all: [null] }` and `{ if: null, then:
true }`, and `narrowRule`, `bindRule` and `listFields` carry the null through. Nothing breaks (the
compile after the gate throws), but the gate vouches for a rule no rail can run.

Cause: the gate walks the rule with `visitCondition` (`src/traverse.ts`), which skips any child that
is not an object, so the gate's visitor never sees the null.

## Shape

Two options; pick with Aron, since `visitCondition` is the one structural walk every walker shares
(json-rules CLAUDE.md, "One structural walk"):

- `visitCondition` hands a non-object child to the visitor (its shape is null) and every visitor
  treats a null shape as it already treats an ambiguous node. Touches every walker.
- `validateRuleInLens` runs `validateRule`'s structural pass first and returns its issues. No walker
  changes; the gate then reports `invalid_condition` and `missing_condition` exactly as
  `validateRule` does.

## Tests

`validateRuleInLens` returns `invalid_condition` for the three rules above; `narrowRule` and
`bindRule` either refuse or carry them unchanged, stated in the test.
