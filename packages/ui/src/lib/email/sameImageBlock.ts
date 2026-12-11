/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailBlock, ImageBlock } from '@template/ui/lib/email/emailBlockTypes';

export const sameImageBlock = (
  blocks: readonly EmailBlock[],
  block: ImageBlock,
): ImageBlock | null =>
  blocks.find(
    (candidate): candidate is ImageBlock =>
      candidate.kind === 'image' && candidate.key === block.key && candidate.src === block.src,
  ) ?? null;
