/**
 * @atlas
 * @kind error
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import type { ApiError } from '@inixiative/api-client';
import { makeError } from '#/lib/errors';

/** A 422 is input Polar refused, such as a billing email; every other failure is Polar's or ours. */
export const polarRequestError = (
  operationKey: string,
  { code, detail, providerStatus }: ApiError,
) =>
  makeError({
    status: providerStatus === 422 ? 422 : 502,
    message: `Polar ${operationKey} failed (${providerStatus ?? code})${detail ? `: ${detail}` : ''}`,
  });
