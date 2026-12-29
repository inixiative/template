import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

export const okQuery = apiQuery(sdk.me.read);
export const okQueryOptions = apiQueryOptions(sdk.project.read, {
  path: { id: 'proj-1' },
});
export const okBatchQuery = apiBatchQuery(sdk.contact.info);
export const okMutation = apiMutation(sdk.token.delete);
export const okBoundMutation = apiMutation(sdk.organization.token.create, {
  path: { id: 'org-1' },
});
