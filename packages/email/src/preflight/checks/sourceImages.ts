/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { scanBodyTags } from '@template/email/render/scanBodyTags';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

export type SourceImage = {
  tag: MjmlTag;
  src: string;
  alt: string;
  isImageBlock: boolean;
};

const MJML_IMAGE_TAGS = ['mj-image', 'mj-carousel-image', 'mj-social-element'] as const;

export const sourceImages = (mjml: string): SourceImage[] => {
  const tags = scanTags(maskHtmlComments(mjml));
  const bodyFrom = tags.find((tag) => tag.name === 'mj-body' && !tag.isClose)?.to ?? 0;
  const bodyTo = tags.findLast((tag) => tag.name === 'mj-body' && tag.isClose)?.from ?? mjml.length;
  const bodyTags = scanBodyTags(mjml);

  const mjImages = MJML_IMAGE_TAGS.flatMap((name) => {
    const srcOf = makeInheritedAttributeLookup(mjml, name, 'src');
    const altOf = makeInheritedAttributeLookup(mjml, name, 'alt');
    const networkOf = makeInheritedAttributeLookup(mjml, name, 'name');
    return bodyTags
      .filter((tag) => tag.name === name && !tag.isClose && tag.to !== -1)
      .map((tag): SourceImage => {
        const openTag = mjml.slice(tag.from, tag.to);
        const src =
          srcOf(openTag) || (name === 'mj-social-element' ? (networkOf(openTag) ?? '') : '');
        return { tag, src, alt: altOf(openTag) ?? '', isImageBlock: name === 'mj-image' };
      });
  });

  const htmlImages = tags
    .filter(
      (tag) =>
        tag.name === 'img' &&
        !tag.isClose &&
        tag.to !== -1 &&
        tag.from >= bodyFrom &&
        tag.from < bodyTo,
    )
    .map((tag): SourceImage => {
      const openTag = mjml.slice(tag.from, tag.to);
      return {
        tag,
        src: tagAttributeValue(openTag, 'src') ?? '',
        alt: tagAttributeValue(openTag, 'alt') ?? '',
        isImageBlock: false,
      };
    });

  return [...mjImages, ...htmlImages].sort((a, b) => a.tag.from - b.tag.from);
};
