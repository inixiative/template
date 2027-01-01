/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type EnclosingComponentOrSlot,
  locateComponentOrSlotAt,
} from '@template/email/render/locate/locateComponentOrSlotAt';
import { locateMjmlParentAt } from '@template/email/render/locate/locateMjmlParentAt';
import {
  type EnclosingEachBlock,
  type EnclosingIfBlock,
  locateTemplateBlocksAt,
} from '@template/email/render/locate/locateTemplateBlocksAt';

export type EmailBlockLocation = {
  eachBlocks: EnclosingEachBlock[];
  ifBlock: EnclosingIfBlock | undefined;
  componentOrSlotStack: EnclosingComponentOrSlot[];
  mjmlParent: string | null;
};

export const locateEmailBlocksAt = (content: string, offset: number): EmailBlockLocation => {
  const clamped = Math.max(0, Math.min(offset, content.length));
  const { eachBlocks, ifBlock } = locateTemplateBlocksAt(content, clamped);

  return {
    eachBlocks,
    ifBlock,
    componentOrSlotStack: locateComponentOrSlotAt(content, clamped),
    mjmlParent: locateMjmlParentAt(content, clamped),
  };
};
