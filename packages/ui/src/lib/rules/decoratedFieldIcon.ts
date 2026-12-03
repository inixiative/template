/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration } from '@inixiative/rules-builder';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';

export const decoratedFieldIcon = (
  decoration: Decoration | undefined,
  model: string | undefined,
  field: string | null | undefined,
): string | undefined => {
  if (!model || !field) return undefined;
  return fieldDecorOf(decoration, model, field)?.icon;
};
