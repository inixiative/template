/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import type { BlockSpan } from '@template/email/render/nodes';
import { parseBlocksAndSpans } from '@template/email/render/parseBlocksAndSpans';

export const parseBlockSpans = (input: string): BlockSpan[] => parseBlocksAndSpans(input).spans;
