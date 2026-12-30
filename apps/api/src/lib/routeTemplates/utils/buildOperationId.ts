/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { camelCase, upperFirst } from 'es-toolkit';
import pluralize from 'pluralize';

type BuildOperationIdArgs = {
  action: string;
  model: string;
  submodel?: string;
  many?: boolean;
  admin?: boolean;
  internal?: boolean;
};

const pascalCase = (str: string) => upperFirst(camelCase(str));

const stripPathParams = (action: string) =>
  action
    .split('/')
    .filter((segment) => segment && !/^\{[^}]+\}$/.test(segment))
    .join('/');

export const normalizeRouteOperation = (action: string): string =>
  camelCase(stripPathParams(action));

export const buildOperationId = ({
  action,
  model,
  submodel,
  many = false,
  admin = false,
  internal = false,
}: BuildOperationIdArgs): string => {
  const parts: string[] = [];

  // Start with admin/internal prefix (lowercase) or model (camelCase)
  if (admin) {
    parts.push('admin');
    parts.push(pascalCase(model));
  } else if (internal) {
    parts.push('internal');
    parts.push(pascalCase(model));
  } else {
    parts.push(camelCase(model));
  }

  // Add action (PascalCase), excluding path parameter segments
  const actionPart = normalizeRouteOperation(action);
  if (actionPart) parts.push(upperFirst(actionPart));

  // Add Many if applicable
  if (many) parts.push('Many');

  // Add submodel (PascalCase, pluralized if many: true)
  if (submodel) {
    parts.push(pascalCase(many ? pluralize(submodel) : submodel));
  }

  return parts.join('');
};
