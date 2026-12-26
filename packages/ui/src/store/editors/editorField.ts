/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
export const EDITOR_FIELD = Symbol('editorField');

export type EditorFieldBrand = {
  readonly [EDITOR_FIELD]: true;
};

export const brandEditorHandler = <Fn extends (...args: never[]) => unknown>(fn: Fn): Fn =>
  Object.assign(fn, { [EDITOR_FIELD]: true as const });

export const isEditorField = (value: unknown): boolean =>
  (typeof value === 'object' || typeof value === 'function') &&
  value !== null &&
  EDITOR_FIELD in value;
