/**
 * @atlas
 * @kind middleware
 * @partOf primitive:errors
 * @uses none
 */
import { API_VERSION_HEADER } from '@template/shared/utils/apiVersionHeader';
import type { Context } from 'hono';
import type { AppError } from '#/lib/errors';
import { apiVersion } from '#/lib/utils/apiVersion';
import type { AppEnv } from '#/types/appEnv';

export const respondAppError = (c: Context<AppEnv>, error: AppError) => {
  const requestId = c.get('requestId') ?? Bun.randomUUIDv7();
  c.header('request-id', requestId);
  c.header(API_VERSION_HEADER, apiVersion());
  error.requestId = requestId;
  const response = error.getResponse();
  return c.newResponse(response.body, response);
};
