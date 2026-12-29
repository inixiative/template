import { organizationCreateToken } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

const customOp = {
  fn: (opts: Parameters<typeof organizationCreateToken>[0]) => organizationCreateToken(opts),
};

export const bad = apiMutation(customOp);
