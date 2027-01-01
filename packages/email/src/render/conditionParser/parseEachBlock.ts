/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */

import { eachMarkerAt } from '@template/email/render/conditionParser/eachMarkerAt';
import { findEachBodyEnd } from '@template/email/render/conditionParser/findEachBodyEnd';
import { END_EACH } from '@template/email/render/conditionParser/grammar';
import type { EachBlock, ParseBlockOptions } from '@template/email/render/conditionParser/types';

export const parseEachBlock = (
  content: string,
  openIdx: number,
  options?: ParseBlockOptions,
): EachBlock | null => {
  const marker = eachMarkerAt(content, openIdx);
  if (!marker) return null;

  const result = findEachBodyEnd(content, marker.next);
  if (result.kind === 'malformed') return null;
  if (result.kind === 'unterminated') {
    if (options?.unterminated !== 'partial') return null;
    return {
      path: marker.path,
      as: marker.as,
      asMissing: marker.asMissing,
      index: marker.index,
      filter: marker.filter,
      filterError: marker.filterError,
      attributeErrors: marker.attributeErrors,
      body: content.slice(marker.next),
      bodyStart: marker.next,
      end: content.length,
      unterminated: true,
    };
  }

  return {
    path: marker.path,
    as: marker.as,
    asMissing: marker.asMissing,
    index: marker.index,
    filter: marker.filter,
    filterError: marker.filterError,
    attributeErrors: marker.attributeErrors,
    body: content.slice(marker.next, result.end - END_EACH.length),
    bodyStart: marker.next,
    end: result.end,
  };
};
