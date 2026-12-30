/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
import type { QueryKey } from '@tanstack/react-query';

export type SdkFunction = (opts: never) => Promise<unknown>;
export type SdkQueryKeyFunction = (opts: never) => QueryKey;

export type SdkOperation<TFn extends SdkFunction = SdkFunction> = {
  readonly fn: TFn;
};

export type SdkQueryOperation<
  TFn extends SdkFunction = SdkFunction,
  TQueryKeyFn extends SdkQueryKeyFunction = SdkQueryKeyFunction,
> = {
  readonly fn: TFn;
  readonly queryKey: TQueryKeyFn;
  readonly static?: true;
};
