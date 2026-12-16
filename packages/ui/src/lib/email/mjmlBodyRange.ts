/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { maskHtmlComments, scanTags } from '@template/email/render/authoring';
import type { SourceRange } from '@template/ui/lib/email/emailBlockTypes';

export const mjmlBodyRange = (mjml: string): SourceRange | null => {
  const tags = scanTags(maskHtmlComments(mjml));
  const open = tags.find((tag) => tag.name === 'mj-body' && !tag.isClose);
  const close = tags.findLast((tag) => tag.name === 'mj-body' && tag.isClose);
  if (!open || !close || open.to === -1 || open.isSelfClose || close.from < open.to) return null;
  return { from: open.to, to: close.from };
};
