import { validatePermission } from '#/middleware/validations/validatePermission';

export const exampleReadRoute = {
  middleware: [validatePermission('read')],
};
