/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import type { Node } from '@template/email/render/nodes';
import { parseBlocksAndSpans } from '@template/email/render/parseBlocksAndSpans';

export const parseBlocks = (input: string): Node[] => parseBlocksAndSpans(input).nodes;
