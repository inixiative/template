import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';

export const attach = (router: { use: (fn: unknown) => void }) => {
  router.use(validateSubmodelPermission('read'));
};
