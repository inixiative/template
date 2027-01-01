/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type EnclosingComponentOrSlot,
  locateComponentOrSlotStackAt,
} from '@template/email/render/locate/locateComponentOrSlotStackAt';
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
  const { eachBlocks, ifBlock } = locateTemplateBlocksAt(content, offset);

  return {
    eachBlocks,
    ifBlock,
    componentOrSlotStack: locateComponentOrSlotStackAt(content, offset),
    mjmlParent: locateMjmlParentAt(content, offset),
  };
};
