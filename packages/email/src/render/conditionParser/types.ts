/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';

export type SourceRange = { from: number; to: number };

export type ParseBlockOptions = {
  unterminated?: 'null' | 'partial';
};

export type Branch = {
  kind: 'if' | 'elseIf' | 'else';
  rule?: Condition;
  ruleError?: string;
  ruleRange?: SourceRange;
  body: string;
  bodyStart: number;
};

export type IfBlock = { branches: Branch[]; end: number; unterminated?: boolean };

export type EachBlock = {
  path: string;
  as?: string;
  asMissing?: boolean;
  index?: string;
  filter?: Condition;
  filterError?: string;
  attributeErrors?: string[];
  body: string;
  bodyStart: number;
  end: number;
  unterminated?: boolean;
};
