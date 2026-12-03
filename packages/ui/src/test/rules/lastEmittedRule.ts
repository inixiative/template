/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { Mock } from 'bun:test';
import type { RuleBuilderValue } from '@template/ui/lib/rules/RuleBuilderValue';

export type EmittedRule = Record<string, unknown> & {
  all?: (Record<string, unknown> & { condition?: { all?: Record<string, unknown>[] } })[];
};

export const lastEmittedRule = (
  onChange: Mock<(value: RuleBuilderValue) => void>,
): EmittedRule | undefined => onChange.mock.calls.at(-1)?.[0] as EmittedRule | undefined;
