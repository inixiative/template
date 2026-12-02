/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';

const OPAQUE_ELEMENTS = new Set(['mj-raw', 'mj-attributes', 'mj-head']);

export const scanBodyTags = (source: string): MjmlTag[] => {
  const tags = scanTags(maskHtmlComments(source));
  const body = tags.find((tag) => tag.name === 'mj-body' && !tag.isClose);
  const bodyEnd =
    tags.findLast((tag) => tag.name === 'mj-body' && tag.isClose)?.from ?? source.length;
  const from = body?.to ?? 0;
  const result: MjmlTag[] = [];
  let opaqueDepth = 0;
  for (const tag of tags) {
    if (tag.from < from || tag.from >= bodyEnd) continue;
    if (OPAQUE_ELEMENTS.has(tag.name) && !tag.isSelfClose) {
      opaqueDepth += tag.isClose ? -1 : 1;
      continue;
    }
    if (opaqueDepth === 0) result.push(tag);
  }
  return result;
};
