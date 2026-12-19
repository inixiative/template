import { validatePermission } from '#/middleware/validations/validatePermission';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';

export const routeAuthorizationMiddleware = () => [
  validatePermission('read'),
  validateSubmodelPermission('create'),
];
