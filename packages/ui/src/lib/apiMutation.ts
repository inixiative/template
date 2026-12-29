/**
 * @atlas
 * @kind constructor
 * @constructs mutationFn
 * @partOf primitive:ui
 * @uses none
 */
import {
  makeAuthenticatedApiFetch,
  type RequestOptionsFor,
} from '@template/ui/lib/makeAuthenticatedApiFetch';
import type { SdkOperation } from '@template/ui/lib/sdkTypes';
import { useAppStore } from '@template/ui/store';

type MutationVariables<TOp extends SdkOperation, TBound> = [TBound] extends [undefined]
  ? Parameters<TOp['fn']>[0]
  : NonNullable<Parameters<TOp['fn']>[0]> extends infer P
    ? P extends object
      ? Omit<P, keyof NonNullable<TBound>> &
          Partial<Pick<P, Extract<keyof NonNullable<TBound>, keyof P>>>
      : P
    : never;

export const apiMutation = <
  TOp extends SdkOperation,
  TBound extends Partial<NonNullable<Parameters<TOp['fn']>[0]>> | undefined = undefined,
>(
  op: TOp,
  boundOptions?: TBound,
) => {
  return async (vars?: MutationVariables<TOp, TBound>) => {
    const { auth } = useAppStore.getState();

    const fetcher = makeAuthenticatedApiFetch<
      Awaited<ReturnType<TOp['fn']>>,
      Parameters<TOp['fn']>[0]
    >(
      op.fn as (
        opts: RequestOptionsFor<Parameters<TOp['fn']>[0]>,
      ) => Promise<Awaited<ReturnType<TOp['fn']>>>,
      {
        spoofUserEmail: auth.spoofUserEmail,
      },
    );

    const merged = boundOptions
      ? { ...(vars as Record<string, unknown> | undefined), ...boundOptions }
      : vars;

    if (merged === undefined) {
      return fetcher();
    }

    return fetcher(merged as Parameters<TOp['fn']>[0]);
  };
};
