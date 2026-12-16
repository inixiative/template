/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import {
  componentTagPattern,
  EACH,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  IF,
  markerEnd,
  RESERVED_BINDING_NAMES,
  TOKEN_PATTERN,
} from '@template/email/render/authoring';
import { MJML_SOURCE_MARK_CLASS } from '@template/ui/lib/email/mjmlSourceMarkClass';
import { sortBy } from 'lodash-es';

export type MjmlSourceMark = { from: number; to: number; className: string };

const RULE_OPENERS = [IF, ELSE_IF, EACH];

const RULE_LITERALS = [ELSE, END, END_EACH];

const TOKEN_ROOT_CLASS: Record<string, string> = {
  sender: MJML_SOURCE_MARK_CLASS.sender,
  recipient: MJML_SOURCE_MARK_CLASS.recipient,
  data: MJML_SOURCE_MARK_CLASS.data,
  system: MJML_SOURCE_MARK_CLASS.system,
};

const indexesOf = (text: string, needle: string): number[] => {
  const indexes: number[] = [];
  for (
    let index = text.indexOf(needle);
    index !== -1;
    index = text.indexOf(needle, index + needle.length)
  ) {
    indexes.push(index);
  }
  return indexes;
};

const tokenMarks = (text: string): MjmlSourceMark[] =>
  [...text.matchAll(TOKEN_PATTERN)]
    .filter((match) => !(match[2] === '' && RESERVED_BINDING_NAMES.has(match[1] ?? '')))
    .map((match) => ({
      from: match.index,
      to: match.index + match[0].length,
      className: TOKEN_ROOT_CLASS[match[1] ?? ''] ?? MJML_SOURCE_MARK_CLASS.binding,
    }));

const blockTagClass = (kind: string | undefined, modifier: string | undefined): string => {
  if (kind === 'component') return MJML_SOURCE_MARK_CLASS.component;
  return modifier === 'default' ? MJML_SOURCE_MARK_CLASS.slotDefault : MJML_SOURCE_MARK_CLASS.slot;
};

const blockTagMarks = (text: string): MjmlSourceMark[] =>
  [...text.matchAll(componentTagPattern())].map((match) => ({
    from: match.index,
    to: match.index + match[0].length,
    className: blockTagClass(match[2], match[4]),
  }));

const ruleMarks = (text: string): MjmlSourceMark[] => [
  ...RULE_OPENERS.flatMap((opener) =>
    indexesOf(text, opener)
      .map((index) => ({
        from: index,
        to: markerEnd(text, index),
        className: MJML_SOURCE_MARK_CLASS.rule,
      }))
      .filter((mark) => mark.to !== -1),
  ),
  ...RULE_LITERALS.flatMap((literal) =>
    indexesOf(text, literal).map((index) => ({
      from: index,
      to: index + literal.length,
      className: MJML_SOURCE_MARK_CLASS.rule,
    })),
  ),
];

export const mjmlSourceMarks = (text: string): MjmlSourceMark[] => {
  const marks = sortBy([...blockTagMarks(text), ...ruleMarks(text), ...tokenMarks(text)], 'from');
  const kept: MjmlSourceMark[] = [];
  let cursor = 0;
  for (const mark of marks) {
    if (mark.from < cursor) continue;
    kept.push(mark);
    cursor = mark.to;
  }
  return kept;
};
