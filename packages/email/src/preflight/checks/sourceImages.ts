/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
import { scanBodyTags } from '@template/email/render/scanBodyTags';
import type { MjmlTag } from '@template/email/render/scanTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

export type SourceImage = {
  tag: MjmlTag;
  src: string;
  alt: string;
};

const MJML_IMAGE_TAGS = ['mj-image', 'mj-carousel-image', 'mj-social-element'] as const;

export const sourceImages = (mjml: string): SourceImage[] => {
  const bodyTags = scanBodyTags(mjml);
  const rawBodyTags = scanBodyTags(mjml, { includeRaw: true });

  const mjImages = MJML_IMAGE_TAGS.flatMap((name) => {
    const matching = bodyTags.filter((tag) => tag.name === name && !tag.isClose && tag.to !== -1);
    if (matching.length === 0) return [];
    const srcOf = makeInheritedAttributeLookup(mjml, name, 'src');
    const altOf = makeInheritedAttributeLookup(mjml, name, 'alt');
    const networkOf =
      name === 'mj-social-element' ? makeInheritedAttributeLookup(mjml, name, 'name') : undefined;
    return matching.map((tag): SourceImage => {
      const openTag = mjml.slice(tag.from, tag.to);
      const src = srcOf(openTag)?.trim() || networkOf?.(openTag)?.trim() || '';
      return { tag, src, alt: altOf(openTag) ?? '' };
    });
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
