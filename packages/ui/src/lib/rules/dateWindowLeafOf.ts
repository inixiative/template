/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { GroupNode, LeafNode } from '@inixiative/rules-builder';

export const dateWindowLeafOf = (group: GroupNode | undefined): LeafNode | undefined =>
  (group?.children ?? []).find(
    (child): child is LeafNode => child.kind === 'leaf' && child.value?.shape === 'dateWindow',
  );
