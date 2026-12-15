/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { EACH, END_EACH, eachMarkerAt, parseEachBlock } from '@template/email/render/authoring';

const collectBindingsAt = (
  content: string,
  base: number,
  offset: number,
  names: string[],
): void => {
  let cursor = 0;
  while (cursor < content.length) {
    const openIndex = content.indexOf(EACH, cursor);
    if (openIndex === -1 || base + openIndex >= offset) return;

    const marker = eachMarkerAt(content, openIndex);
    if (!marker) return;

    const block = parseEachBlock(content, openIndex);
    const bodyEnd = block ? block.end - END_EACH.length : undefined;
    const bodyFrom = base + marker.next;
    const bodyTo = base + (bodyEnd ?? content.length);

    if (offset >= bodyFrom && offset <= bodyTo) {
      if (marker.as) names.push(marker.as);
      if (marker.index) names.push(marker.index);
      collectBindingsAt(content.slice(marker.next, bodyEnd), bodyFrom, offset, names);
      return;
    }

    if (!block) return;
    cursor = block.end;
  }
};

export const enclosingLoopBindings = (doc: string, offset: number): string[] => {
  const names: string[] = [];
  collectBindingsAt(doc, 0, offset, names);
  return names;
};
