import { projectRead, projectReadQueryKey } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';

export const bad = apiQueryOptions(
  {
    fn: (opts: Parameters<typeof projectRead>[0]) => projectRead(opts),
    queryKey: projectReadQueryKey,
  },
  { path: { id: 'proj-1' } },
);
