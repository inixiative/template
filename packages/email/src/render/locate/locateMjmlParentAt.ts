/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { MJML_CHILD_TAGS, MJML_VOID_TAGS } from '@template/email/render/mjmlNesting';
import { scanTags } from '@template/email/render/scanTags';
import { clamp } from 'es-toolkit';

export const locateMjmlParentAt = (content: string, offset: number): string | null => {
  const clampedOffset = clamp(offset, 0, content.length);
  const stack: string[] = [];

  for (const tag of scanTags(maskHtmlComments(content))) {
    if (tag.to === -1 || tag.to > clampedOffset) break;
    const name = tag.name.toLowerCase();
    if (!Object.hasOwn(MJML_CHILD_TAGS, name)) continue;
    if (tag.isSelfClose || MJML_VOID_TAGS.has(name)) continue;
    if (!tag.isClose) {
      stack.push(name);
      continue;
    }
    const index = stack.lastIndexOf(name);
    if (index !== -1) stack.splice(index);
  }

  return stack.at(-1) ?? null;
};
