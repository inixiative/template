/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';

const HEAD_ELEMENTS = new Set(['mj-attributes', 'mj-head']);
const OPAQUE_ELEMENTS = new Set(['mj-raw', 'mj-attributes', 'mj-head']);

export const scanBodyTags = (
  source: string,
  options?: { includeRaw?: boolean; tags?: readonly MjmlTag[] },
): MjmlTag[] => {
  const tags = options?.tags ?? scanTags(maskHtmlComments(source));
  const body = tags.find((tag) => tag.name === 'mj-body' && !tag.isClose);
  if (body?.isSelfClose) return [];
  const bodyEnd =
    tags.findLast((tag) => tag.name === 'mj-body' && tag.isClose)?.from ?? source.length;
  const from = body?.to ?? 0;
  const opaque = options?.includeRaw ? HEAD_ELEMENTS : OPAQUE_ELEMENTS;
  const result: MjmlTag[] = [];
  let opaqueDepth = 0;
  for (const tag of tags) {
    if (tag.from < from || tag.from >= bodyEnd) continue;
    if (opaque.has(tag.name) && !tag.isSelfClose) {
      opaqueDepth += tag.isClose ? -1 : 1;
      continue;
    }
    if (opaqueDepth === 0) result.push(tag);
  }
  return result;
};
