/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';
import { decode } from 'he';

const HTML_COMMENT = /<!--[\s\S]*?-->/g;

export const mjmlPreviewText = (mjml: string, preScannedTags?: readonly MjmlTag[]): string => {
  const tags = (preScannedTags ?? scanTags(maskHtmlComments(mjml))).filter((tag) => tag.to !== -1);
  const headOpen = tags.find((tag) => tag.name === 'mj-head' && !tag.isClose && !tag.isSelfClose);
  const headClose =
    headOpen &&
    tags.find((tag) => tag.name === 'mj-head' && tag.isClose && tag.from > headOpen.from);
  if (!headOpen || !headClose) return '';
  const open = tags.find(
    (tag) =>
      tag.name === 'mj-preview' &&
      !tag.isClose &&
      tag.from > headOpen.from &&
      tag.from < headClose.from,
  );
  const close =
    open && tags.find((tag) => tag.name === 'mj-preview' && tag.isClose && tag.from >= open.to);
  if (!open || !close) return '';
  return decode(mjml.slice(open.to, close.from).replace(HTML_COMMENT, ''));
};
