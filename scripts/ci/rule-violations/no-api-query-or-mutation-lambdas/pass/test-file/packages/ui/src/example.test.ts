import { meRead, tokenDelete } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';

export const testQuery = apiQuery((opts) => meRead(opts));
export const testMutation = apiMutation((opts) => tokenDelete(opts));
