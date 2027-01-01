/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { MJML_CHILD_TAGS } from '@template/email/render/mjmlNesting';
import { scanTags } from '@template/email/render/scanTags';

const VOID_MJML_TAGS: ReadonlySet<string> = new Set(['mj-divider', 'mj-spacer', 'mj-image']);

export const locateMjmlParentAt = (content: string, offset: number): string | null => {
  const clamped = Math.max(0, Math.min(offset, content.length));
  const stack: string[] = [];

  for (const tag of scanTags(maskHtmlComments(content))) {
    if (tag.to === -1 || tag.to > clamped) break;
    const name = tag.name.toLowerCase();
    if (!Object.hasOwn(MJML_CHILD_TAGS, name)) continue;
    if (tag.isSelfClose || VOID_MJML_TAGS.has(name)) continue;
    if (!tag.isClose) {
      stack.push(name);
      continue;
    }
    const index = stack.lastIndexOf(name);
    if (index !== -1) stack.splice(index);
  }

  return stack.at(-1) ?? null;
};
