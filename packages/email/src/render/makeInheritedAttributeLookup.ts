/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

export const makeInheritedAttributeLookup = (
  source: string,
  tagName: string,
  name: string,
): ((openTag: string) => string | undefined) => {
  const tags = scanTags(maskHtmlComments(source)).filter((tag) => tag.to !== -1);
  const defaults: MjmlTag[] = [];
  let inAttributes = false;
  for (const tag of tags) {
    if (tag.name === 'mj-attributes' && !tag.isSelfClose) inAttributes = !tag.isClose;
    else if (inAttributes && !tag.isClose) defaults.push(tag);
  }
  const openTagOf = (tag: MjmlTag) => source.slice(tag.from, tag.to);
  const attributeOf = (tag: MjmlTag) => tagAttributeValue(openTagOf(tag), name);
  const classes = new Map<string, string>();
  for (const tag of defaults) {
    const className =
      tag.name === 'mj-class' ? tagAttributeValue(openTagOf(tag), 'name') : undefined;
    const value = attributeOf(tag);
    if (className && value !== undefined) classes.set(className, value);
  }
  const lastSetting = (defaultName: string) =>
    defaults.findLast((tag) => tag.name === defaultName && attributeOf(tag) !== undefined);
  const ownDefault = lastSetting(tagName);
  const allDefault = lastSetting('mj-all');
  return (openTag) => {
    const own = tagAttributeValue(openTag, name);
    if (own !== undefined) return own;
    const classNames = (tagAttributeValue(openTag, 'mj-class') ?? '').split(/\s+/).filter(Boolean);
    const fromClass = classNames
      .map((className) => classes.get(className))
      .findLast((value) => value !== undefined);
    if (fromClass !== undefined) return fromClass;
    return (ownDefault && attributeOf(ownDefault)) ?? (allDefault && attributeOf(allDefault));
  };
};
