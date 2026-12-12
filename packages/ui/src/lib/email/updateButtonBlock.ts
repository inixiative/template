/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { openTagWithAttribute } from '@template/email/render/authoring';
import type { ButtonBlock } from '@template/ui/lib/email/emailBlockTypes';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';
import { escape as escapeHtml } from 'lodash-es';

export const updateButtonBlock = (
  mjml: string,
  block: ButtonBlock,
  { label, href }: { label: string; href: string },
): string => {
  const withLabel =
    label === block.label ? mjml : spliceSourceRange(mjml, block.innerRange, escapeHtml(label));
  if (href.trim() === block.href) return withLabel;
  const openTag = withLabel.slice(block.openTagRange.from, block.openTagRange.to);
  return spliceSourceRange(
    withLabel,
    block.openTagRange,
    openTagWithAttribute(openTag, 'href', href.trim()),
  );
};
