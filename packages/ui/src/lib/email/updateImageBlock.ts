/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { openTagWithAttribute } from '@template/email/render/authoring';
import type { ImageBlock } from '@template/ui/lib/email/emailBlockTypes';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';

export const updateImageBlock = (
  mjml: string,
  block: ImageBlock,
  { src, alt, href }: { src: string; alt: string; href: string },
): string => {
  const openTag = mjml.slice(block.openTagRange.from, block.openTagRange.to);
  const withSource = openTagWithAttribute(openTag, 'src', src.trim());
  const withAlt = openTagWithAttribute(withSource, 'alt', alt);
  const withHref = openTagWithAttribute(withAlt, 'href', href.trim() ? href.trim() : null);
  return spliceSourceRange(mjml, block.openTagRange, withHref);
};
