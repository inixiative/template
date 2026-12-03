/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decor, Decoration } from '@inixiative/rules-builder';

export type FieldDecor = Decor & { hidden?: boolean; order?: number };

export const fieldDecorOf = (
  decoration: Decoration | undefined,
  model: string,
  field: string,
): FieldDecor | undefined => decoration?.labels?.fields?.[`${model}.${field}`];
