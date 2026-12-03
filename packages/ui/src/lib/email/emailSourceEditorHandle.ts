/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
export type EmailSourceEditorSelection = {
  from: number;
  to: number;
  doc: string;
  insertAt: number;
};

export type EmailSourceEditorHandle = {
  getSelection: () => EmailSourceEditorSelection;
  replaceRange: (from: number, to: number, text: string) => void;
};
