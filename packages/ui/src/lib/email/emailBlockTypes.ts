/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
export type SourceRange = { from: number; to: number };

export type InsertPoint = { at: number; isSectionWrapped: boolean; componentSlug: string | null };

type BlockBase = {
  key: string;
  range: SourceRange;
  componentSlug: string | null;
  insertAfter: InsertPoint;
  removeRange: SourceRange;
  siblingGroup: string | null;
};

export type HeadingBlock = BlockBase & { kind: 'heading'; html: string; innerRange: SourceRange };
export type TextBlock = BlockBase & { kind: 'text'; html: string; innerRange: SourceRange };
export type ButtonBlock = BlockBase & {
  kind: 'button';
  label: string;
  href: string;
  openTagRange: SourceRange;
  innerRange: SourceRange;
};
export type ImageBlock = BlockBase & {
  kind: 'image';
  src: string;
  alt: string;
  href: string;
  openTagRange: SourceRange;
};
export type SpacerBlock = BlockBase & { kind: 'spacer' };
export type DividerBlock = BlockBase & { kind: 'divider' };
export type CustomBlock = BlockBase & { kind: 'custom' };

export type EmailBlock =
  | HeadingBlock
  | TextBlock
  | ButtonBlock
  | ImageBlock
  | SpacerBlock
  | DividerBlock
  | CustomBlock;

export type EmailBlockKind = EmailBlock['kind'];

export type NewEmailBlockKind = Exclude<EmailBlockKind, 'custom'>;

export type EmailBlockGroup = {
  key: string;
  componentSlug: string | null;
  blocks: EmailBlock[];
  insertAfter: InsertPoint | null;
};

export type EmailBlockDocument = {
  groups: EmailBlockGroup[];
  leadingInsert: InsertPoint | null;
  parseError?: string;
};
