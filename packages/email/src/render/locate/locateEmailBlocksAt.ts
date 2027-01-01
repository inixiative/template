/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type EnclosingComponent,
  locateComponentsAt,
} from '@template/email/render/locate/locateComponentsAt';
import {
  type EnclosingEachBlock,
  locateEachBlocksAt,
} from '@template/email/render/locate/locateEachBlocksAt';
import {
  type EnclosingIfBlock,
  locateIfBlockAt,
} from '@template/email/render/locate/locateIfBlockAt';
import { locateMjmlParentAt } from '@template/email/render/locate/locateMjmlParentAt';
import { type EnclosingSlot, locateSlotsAt } from '@template/email/render/locate/locateSlotsAt';

export type EmailBlockLocation = {
  eachBlocks: EnclosingEachBlock[];
  ifBlock: EnclosingIfBlock | undefined;
  components: EnclosingComponent[];
  slots: EnclosingSlot[];
  mjmlParent: string | null;
};

export const locateEmailBlocksAt = (content: string, offset: number): EmailBlockLocation => ({
  eachBlocks: locateEachBlocksAt(content, offset),
  ifBlock: locateIfBlockAt(content, offset),
  components: locateComponentsAt(content, offset),
  slots: locateSlotsAt(content, offset),
  mjmlParent: locateMjmlParentAt(content, offset),
});
