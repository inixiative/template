import { meRead } from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import type { SdkOperation } from '@template/ui/lib/sdkTypes';

export const bad = apiQuery(({ fn: meRead } as SdkOperation));
