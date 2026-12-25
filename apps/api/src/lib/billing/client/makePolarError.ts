/**
 * @atlas
 * @kind error
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import type { PolarResponse } from '#/lib/billing/client/makePolarRequest';
import { makeError } from '#/lib/errors';

const detailOf = ({ status, data }: PolarResponse<unknown>): string => {
  if (typeof data === 'object' && data !== null && 'detail' in data)
    return JSON.stringify(data.detail);
  return String(data || status);
};

export const makePolarError = (operation: string, response: PolarResponse<unknown>) => {
  const { status } = response;
  const detail = detailOf(response);
  if (status === 422 && detail.toLowerCase().includes('already exists'))
    return makeError({ status: 409, message: `Polar ${operation} conflict: ${detail}` });
  return makeError({
    status: status >= 500 ? 502 : 422,
    message: `Polar ${operation} failed (${status}): ${detail}`,
  });
};
