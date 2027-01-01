/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { visitTemplateBlocks } from '@template/email/render/conditionParser/visitTemplateBlocks';
import { clamp } from 'es-toolkit';

export type EnclosingEachBlock = {
  path: string;
  at: string | undefined;
  as: string | undefined;
  index: string | undefined;
};

export const locateEachBlocksAt = (content: string, offset: number): EnclosingEachBlock[] => {
  const clampedOffset = clamp(offset, 0, content.length);
  const eachBlocks: EnclosingEachBlock[] = [];

  visitTemplateBlocks(
    content,
    {
      loop: (block, loop, position) => {
        const base = position.from - position.openIdx;
        const bodyFrom = base + block.bodyStart;
        const bodyTo = bodyFrom + block.body.length;
        if (clampedOffset >= bodyFrom && clampedOffset <= bodyTo) {
          eachBlocks.push({
            path: block.path,
            at: loop.iterated,
            as: block.as,
            index: block.index,
          });
        }
        return undefined;
      },
    },
    undefined,
    { unterminated: 'partial' },
  );

  return eachBlocks;
};
