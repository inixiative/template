/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { scanTags, VOID_TAGS } from '@template/email/render/authoring';

export const enclosingMjmlTag = (doc: string, offset: number): string | null => {
  const stack: string[] = [];

  for (const tag of scanTags(doc)) {
    if (tag.from >= offset || tag.to === -1) break;
    if (tag.isSelfClose || VOID_TAGS.has(tag.name.toLowerCase())) continue;
    if (!tag.isClose) {
      stack.push(tag.name);
      continue;
    }
    const index = stack.lastIndexOf(tag.name);
    if (index !== -1) stack.splice(index);
  }

  return stack.at(-1) ?? null;
};
