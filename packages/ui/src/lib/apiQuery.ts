/**
 * @atlas
 * @kind constructor
 * @constructs queryFn
 * @partOf primitive:ui
 * @uses none
 */
import type { QueryFunctionContext } from '@tanstack/react-query';
import {
  makeAuthenticatedApiFetch,
  type RequestOptionsFor,
} from '@template/ui/lib/makeAuthenticatedApiFetch';
import type { SdkOperation } from '@template/ui/lib/sdkTypes';
import { useAppStore } from '@template/ui/store';

export const apiQuery = <TOp extends SdkOperation>(op: TOp) => {
  return async (context: QueryFunctionContext) => {
    const { auth } = useAppStore.getState();

    return makeAuthenticatedApiFetch<Awaited<ReturnType<TOp['fn']>>, Parameters<TOp['fn']>[0]>(
      op.fn as (
        opts: RequestOptionsFor<Parameters<TOp['fn']>[0]>,
      ) => Promise<Awaited<ReturnType<TOp['fn']>>>,
      {
        spoofUserEmail: auth.spoofUserEmail,
      },
    )(context);
  };
};
