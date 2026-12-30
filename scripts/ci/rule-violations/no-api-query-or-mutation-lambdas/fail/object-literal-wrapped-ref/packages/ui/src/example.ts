import { organizationCreateToken } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

const wrapped = (opts: Parameters<typeof organizationCreateToken>[0]) =>
  organizationCreateToken(opts);

export const bad = apiMutation({ fn: wrapped });
