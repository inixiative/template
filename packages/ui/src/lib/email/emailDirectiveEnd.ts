/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { EACH, IF, parseEachBlock, parseIfBlock } from '@template/email/render/authoring';

export const emailDirectiveEnd = (source: string, at: number): number | null => {
  if (source.startsWith(IF, at)) return parseIfBlock(source, at)?.end ?? null;
  if (source.startsWith(EACH, at)) return parseEachBlock(source, at)?.end ?? null;
  return null;
};
