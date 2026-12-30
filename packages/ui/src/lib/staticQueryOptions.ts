/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { SdkQueryOperation } from '@template/ui/lib/sdkTypes';

export type StaticQueryOptions = {
  readonly meta: { readonly public: true; readonly static: true };
  readonly staleTime: number;
  readonly gcTime: number;
};

export const staticQueryOptions = <TOp extends SdkQueryOperation>(
  op: TOp,
): TOp extends { readonly static: true } ? StaticQueryOptions : Record<never, never> =>
  (op.static
    ? {
        meta: { public: true, static: true },
        staleTime: Number.POSITIVE_INFINITY,
        gcTime: Number.POSITIVE_INFINITY,
      }
    : {}) as TOp extends { readonly static: true } ? StaticQueryOptions : Record<never, never>;
