import { organizationReadManyTokens } from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';

export const bad = apiQuery({
  fn: (opts: Parameters<typeof organizationReadManyTokens>[0]) =>
    organizationReadManyTokens({ ...opts, path: { id: 'org-1' } }),
});
