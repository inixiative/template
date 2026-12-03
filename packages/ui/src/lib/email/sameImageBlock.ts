/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { ImageBlock } from '@template/ui/lib/email/emailBlockTypes';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';

export const sameImageBlock = (current: string, block: ImageBlock): ImageBlock | null => {
  const images = parseEmailBlocks(current)
    .groups.flatMap((group) => group.blocks)
    .filter(
      (candidate): candidate is ImageBlock =>
        candidate.kind === 'image' && candidate.src === block.src,
    );
  return (
    images.find((image) => image.key === block.key) ??
    (images.length === 1 ? (images[0] ?? null) : null)
  );
};
