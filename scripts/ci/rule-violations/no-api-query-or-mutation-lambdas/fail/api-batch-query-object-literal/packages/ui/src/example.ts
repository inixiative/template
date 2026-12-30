import { meReadManyIntegrations, meReadManyIntegrationsQueryKey } from '@template/sdk';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

export const bad = apiBatchQuery({
  fn: (opts: Parameters<typeof meReadManyIntegrations>[0]) => meReadManyIntegrations(opts),
  queryKey: meReadManyIntegrationsQueryKey,
});
