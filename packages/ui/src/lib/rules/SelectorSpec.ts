/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';

export type SelectorSpec = NonNullable<ArrayNode['selectors']>[number];
