/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { attributeColumnForValueType } from '@template/shared/attributes/parsing/attributeColumnForValueType';
import {
  ATTRIBUTE_COLUMN_NAMES,
  type AttributeTypedColumns,
  AttributeValidationError,
  type AttributeValidationIssue,
} from '@template/shared/attributes/typing/columns';
import type { AttributeValueConstraints } from '@template/shared/attributes/typing/definition';
import type { AttributeValueType } from '@template/shared/attributes/typing/valueTypes';
import { validateAttributeValue } from '@template/shared/attributes/writing/validateAttributeValue';
import { throwCollectedErrors } from '@template/shared/utils/throwCollectedErrors';

export const validateAttributeTypedColumns = (
  valueType: AttributeValueType,
  row: Partial<AttributeTypedColumns>,
  constraints?: AttributeValueConstraints,
): unknown => {
  const targetColumn = attributeColumnForValueType(valueType);
  const rawValue = row[targetColumn];

  throwCollectedErrors<AttributeValidationIssue>(
    (issues) => new AttributeValidationError(issues),
    (issues) => {
      for (const column of ATTRIBUTE_COLUMN_NAMES) {
        if (column === targetColumn) continue;
        if (row[column] !== null && row[column] !== undefined) {
          issues.push({
            code: 'unexpected_attribute_column',
            message: `Column '${column}' must be null when valueType is '${valueType}' (expected '${targetColumn}')`,
            path: [column],
          });
        }
      }

      if (rawValue === null || rawValue === undefined) {
        issues.push({
          code: 'missing_attribute_value',
          message: `Column '${targetColumn}' is required when valueType is '${valueType}'`,
          path: [targetColumn],
        });
      }
    },
  );

  return validateAttributeValue(valueType, rawValue, constraints, {
    context: `Column '${targetColumn}'`,
    pathPrefix: [targetColumn],
  });
};
