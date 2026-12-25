/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
import type { AttributeListItem } from '@template/shared/attributes/typing/valueTypes';

/** Uniform 6-column contract carried by every model registered in ATTRIBUTE_MODELS. */
export const ATTRIBUTE_COLUMN_NAMES = [
  'valueBoolean',
  'valueText',
  'valueNumber',
  'valueDate',
  'valueJson',
  'valueJsonArray',
] as const;

export type AttributeColumnName = (typeof ATTRIBUTE_COLUMN_NAMES)[number];

/** Typed value columns stored on any Attribute-capable model (e.g. Setting). */
export type AttributeTypedColumns = {
  valueBoolean: boolean | null;
  valueText: string | null;
  valueNumber: number | null;
  valueDate: Date | string | null;
  valueJson: unknown;
  valueJsonArray: unknown;
};

/** Encoded columns produced for writes: at most one column populated, the others null. */
export type AttributeEncodedColumns = {
  valueBoolean: boolean | null;
  valueText: string | null;
  valueNumber: number | null;
  valueDate: Date | null;
  valueJson: unknown;
  valueJsonArray: AttributeListItem[] | null;
};

export const EMPTY_ATTRIBUTE_COLUMNS: AttributeEncodedColumns = {
  valueBoolean: null,
  valueText: null,
  valueNumber: null,
  valueDate: null,
  valueJson: null,
  valueJsonArray: null,
};

export type AttributeValidationIssue = {
  code: string;
  message: string;
  path?: string[];
};

export class AttributeValidationError extends Error {
  readonly issues: AttributeValidationIssue[];

  constructor(issues: AttributeValidationIssue[], message?: string) {
    super(message ?? issues.map((issue) => issue.message).join('; '));
    this.name = 'AttributeValidationError';
    this.issues = issues;
  }
}
