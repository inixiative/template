/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
export type NewEmailBlockKind = 'heading' | 'text' | 'button' | 'image' | 'divider' | 'spacer';
export type EmailBlockField = 'content' | 'href' | 'src' | 'alt' | 'height' | 'border-width';
export type SourceRange = { from: number; to: number };
export type EmailFieldRange = SourceRange & { value: string; missing?: boolean };
export type EmailBlock = SourceRange & {
  kind: NewEmailBlockKind | 'custom' | 'component' | 'slot' | 'condition' | 'loop';
  group?: number;
  label?: string;
  fields?: Partial<Record<EmailBlockField, EmailFieldRange>>;
};
