/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export type TagAttribute = {
  name: string;
  value: string | undefined;
  from: number;
  to: number;
};

const TAG_NAME = /^<\/?[^\s/>]*/;

export const tagAttributes = (openTag: string): TagAttribute[] => {
  const attribute = /\s+([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
  attribute.lastIndex = TAG_NAME.exec(openTag)?.[0].length ?? 0;
  const attributes: TagAttribute[] = [];
  for (let match = attribute.exec(openTag); match; match = attribute.exec(openTag)) {
    attributes.push({
      name: match[1] ?? '',
      value: match[2] ?? match[3] ?? match[4],
      from: match.index,
      to: attribute.lastIndex,
    });
  }
  return attributes;
};
