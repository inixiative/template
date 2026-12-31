/**
 * @atlas
 * @kind middleware
 * @partOf primitive:errors
 * @uses infrastructure:prisma, primitive:shared, infrastructure:observability, primitive:routeTemplates
 */
import { ApiError } from '@inixiative/api-client';
import {
  FindForUpdateLockTimeoutError,
  isUniqueConstraintError,
  isWriteConflictError,
  LockLostError,
  Prisma,
  RawWhereError,
  RuleReferenceError,
} from '@template/db';
import { isEmailContentError } from '@template/email/errors/isEmailContentError';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import { AttributeValidationError } from '@template/shared/attributes';
import type { HttpErrorCode } from '@template/shared/errors';
import { log } from '@template/shared/logger';
import { isTest } from '@template/shared/utils';
import { lowerCase } from 'es-toolkit';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { errorReporter } from '#/lib/errorReporter';
import { makeError } from '#/lib/errors';
import { isStorageNotFoundError } from '#/lib/storage';
import { ResponseValidationError } from '#/lib/utils/makeController';
import { formatZodIssues } from '#/middleware/error/formatZodIssues';
import { isZodError } from '#/middleware/error/isZodError';
import { respond422 } from '#/middleware/error/respond422';
import { respond500 } from '#/middleware/error/respond500';
import { respondAppError } from '#/middleware/error/respondAppError';
import { toAppError } from '#/middleware/error/toAppError';
import type { AppEnv } from '#/types/appEnv';

export const errorHandlerMiddleware = async (err: unknown, c: Context<AppEnv>) => {
  c.header('Cache-Control', 'no-store');

  if (isZodError(err)) {
    return respond422(c, formatZodIssues(err));
  }

  if (err instanceof ResponseValidationError) {
    log.error('Response validation failed:', err.zodError);
    return respond500(c, err);
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return respondAppError(c, makeError({ status: 400, message: 'Invalid query parameters' }));
  }

  if (err instanceof RawWhereError && err.code === 'invalid_value') {
    return respondAppError(c, makeError({ status: 400, message: 'Invalid query parameters' }));
  }

  if (isUniqueConstraintError(err)) {
    const model = lowerCase((err.meta?.modelName as string | undefined) ?? 'record');
    return respondAppError(
      c,
      makeError({ status: 409, message: `A matching ${model} already exists` }),
    );
  }

  if (err instanceof ApiError) {
    // why: an upstream 401 is a provider rejection, never an expired app session
    const status = (err.status === 401 ? 502 : err.status) as HttpErrorCode;
    if (status >= 500) {
      errorReporter.captureException(err, {
        extra: { statusCode: status, path: c.req.path, method: c.req.method },
      });
    }
    return respondAppError(c, makeError({ status, message: err.code }));
  }

  if (isWriteConflictError(err))
    return respondAppError(c, makeError({ status: 409, message: 'Write conflict' }));

  if (err instanceof FindForUpdateLockTimeoutError)
    return respondAppError(
      c,
      makeError({ status: 409, message: 'Another request is writing this record; please retry' }),
    );

  if (err instanceof LockLostError)
    return respondAppError(
      c,
      makeError({ status: 409, message: 'Lost the lock guarding this write; please retry' }),
    );

  if (err instanceof StoredPermissionRuleRefusedError) {
    log.error('A stored permission rule is refused:', err.message);
    return respondAppError(
      c,
      makeError({
        status: 409,
        message:
          'A permission rule stored on this record, or on its user, organization or space, is no longer valid. An owner sets the rules again (setTenantPermissionRules): saving says what is wrong, null clears them.',
      }),
    );
  }

  if (err instanceof RuleReferenceError)
    return respondAppError(
      c,
      makeError({ status: 422, message: err.message, details: err.details }),
    );

  if (isEmailContentError(err))
    return respondAppError(c, makeError({ status: 422, message: err.message }));

  if (err instanceof AttributeValidationError)
    return respondAppError(
      c,
      makeError({ status: 422, message: err.message, details: err.issues }),
    );

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    return respondAppError(c, makeError({ status: 404, message: 'Resource not found' }));
  }

  if (isStorageNotFoundError(err)) {
    return respondAppError(c, makeError({ status: 404, message: 'Stored object not found' }));
  }

  if (err instanceof HTTPException) {
    if (err.status >= 500) {
      errorReporter.captureException(err, {
        extra: { statusCode: err.status, path: c.req.path, method: c.req.method },
      });
      if (isTest) log.error('Error in handler:', err);
    }
    return respondAppError(c, toAppError(err));
  }

  errorReporter.captureException(err, { extra: { path: c.req.path, method: c.req.method } });
  return respond500(c, err);
};
