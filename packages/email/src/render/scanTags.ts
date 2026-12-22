/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export type MjmlTag = {
  from: number;
  to: number;
  name: string;
  isClose: boolean;
  isSelfClose: boolean;
};

const tagEndAt = (source: string, start: number): number => {
  let quote: string | null = null;
  for (let index = start; index < source.length; index += 1) {
    const ch = source[index];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '>') return index + 1;
  }
  return -1;
};

export const scanTags = (source: string): MjmlTag[] => {
  const tags: MjmlTag[] = [];
  let cursor = 0;

  while (cursor < source.length) {
    const from = source.indexOf('<', cursor);
    if (from === -1) break;

    const isClose = source[from + 1] === '/';
    let index = from + (isClose ? 2 : 1);
    const nameStart = index;
    while (index < source.length && /[\w:-]/.test(source[index] ?? '')) index += 1;
    const name = source.slice(nameStart, index);

    if (name === '' || !/^[a-zA-Z]/.test(name)) {
      cursor = from + 1;
      continue;
    }

    const to = tagEndAt(source, index);
    if (to === -1) {
      tags.push({ from, to: -1, name, isClose, isSelfClose: false });
      break;
    }

    tags.push({ from, to, name, isClose, isSelfClose: source[to - 2] === '/' });
    cursor = to;
  }

  return tags;
};
