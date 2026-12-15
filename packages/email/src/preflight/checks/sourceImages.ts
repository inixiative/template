/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { scanBodyTags } from '@template/email/render/scanBodyTags';
import type { MjmlTag } from '@template/email/render/scanTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

export type SourceImage = {
  tag: MjmlTag;
  src: string;
  alt: string;
};

const MJML_IMAGE_TAGS = new Set(['mj-image', 'mj-carousel-image', 'mj-social-element']);

export const sourceImages = (mjml: string, scannedTags?: readonly MjmlTag[]): SourceImage[] => {
  const bodyTags = scanBodyTags(mjml, { tags: scannedTags });
  const rawBodyTags = scanBodyTags(mjml, { includeRaw: true, tags: scannedTags });

  const mjImages = bodyTags
    .filter((tag) => MJML_IMAGE_TAGS.has(tag.name) && !tag.isClose && tag.to !== -1)
    .map((tag): SourceImage => {
      const openTag = mjml.slice(tag.from, tag.to);
      const src =
        tagAttributeValue(openTag, 'src')?.trim() ||
        (tag.name === 'mj-social-element'
          ? (tagAttributeValue(openTag, 'name')?.trim() ?? '')
          : '');
      return { tag, src, alt: tagAttributeValue(openTag, 'alt') ?? '' };
    });

  const htmlImages = rawBodyTags
    .filter((tag) => tag.name === 'img' && !tag.isClose && tag.to !== -1)
    .map((tag): SourceImage => {
      const openTag = mjml.slice(tag.from, tag.to);
      return {
        tag,
        src: tagAttributeValue(openTag, 'src')?.trim() ?? '',
        alt: tagAttributeValue(openTag, 'alt') ?? '',
      };
    });

  return [...mjImages, ...htmlImages].sort((a, b) => a.tag.from - b.tag.from);
};
