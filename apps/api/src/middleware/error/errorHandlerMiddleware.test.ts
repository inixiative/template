import { describe, expect, it } from 'bun:test';
import { ApiError } from '@inixiative/api-client';
import { FindForUpdateLockTimeoutError, LockLostError, Prisma, RawWhereError } from '@template/db';
import { AttributeValidationError } from '@template/shared/attributes';
import { HTTPException } from 'hono/http-exception';
import { makeError } from '#/lib/errors';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody } from '#tests/utils/request';

const { fetch } = createTestApp({
  mount: [
    (app) => {
      app.get('/plain', () => {
        throw new HTTPException(409, { message: 'Signet revision changed' });
      });
      app.get('/plain-empty', () => {
        throw new HTTPException(403);
      });
      app.get('/plain-unmapped', () => {
        throw new HTTPException(418, { message: 'Short and stout' });
      });
      app.get('/plain-with-res', () => {
        throw new HTTPException(401, {
          res: new Response('Unauthorized', {
            status: 401,
            headers: {
              'WWW-Authenticate': 'Bearer',
              'Content-Type': 'text/plain',
              'Content-Language': 'en',
            },
          }),
        });
      });
      app.get('/app-error', () => {
        throw makeError({ status: 404, message: 'Library owner mismatch' });
      });
      app.get('/prisma-missing', () => {
        throw new Prisma.PrismaClientKnownRequestError('missing', {
          code: 'P2025',
          clientVersion: Prisma.prismaVersion.client,
        });
      });
      app.get('/find-for-update-timeout', () => {
        throw new FindForUpdateLockTimeoutError('User', 'User:abc (+2)', 3_000);
      });
      app.get('/lock-lost', () => {
        throw new LockLostError('lock:cronJobs:schedulers');
      });
      app.get('/attribute-invalid', () => {
        throw new AttributeValidationError([
          { code: 'invalid_attribute_type', message: 'Expected finite number', path: ['value'] },
        ]);
      });
      app.get('/storage-missing', () => {
        const error = new Error('The specified key does not exist.');
        error.name = 'NoSuchKey';
        throw error;
      });
      app.get('/storage-missing-bucket', () => {
        const error = Object.assign(new Error('The specified bucket does not exist.'), {
          name: 'NoSuchBucket',
          $metadata: { httpStatusCode: 404 },
        });
        throw error;
      });
      app.get('/raw-where-invalid-value', () => {
        throw new RawWhereError('invalid_value', 'reserved capability format');
      });
      app.get('/raw-where-internal', () => {
        throw new RawWhereError('pattern_mismatch', 'unexpected anchor column');
      });
      app.get('/api-error-conflict', () => {
        throw new ApiError('renewal_rejected', 409);
      });
      app.get('/api-error-upstream-401', () => {
        throw new ApiError('provider_rejected', 401);
      });
      app.get('/raw', () => {
        throw new Error('boom');
      });
    },
  ],
});

const expectEnvelope = async (response: Response, expected: Record<string, unknown>) => {
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(response.headers.get('cache-control')).toBe('no-store');
  const body = await parseErrorBody(response);
  expect(body).toMatchObject(expected);
  expect(body.requestId).toEqual(expect.any(String));
  expect(response.headers.get('request-id')).toBe(body.requestId);
  return body;
};

describe('errorHandlerMiddleware', () => {
  it('turns a plain HTTPException into the envelope with its status and message', async () => {
    const response = await fetch(get('/plain'));

    expect(response.status).toBe(409);
    await expectEnvelope(response, {
      error: 'CONFLICT',
      message: 'Signet revision changed',
      guidance: 'fixInput',
    });
  });

  it('falls back to the status name when a plain HTTPException has no message', async () => {
    const response = await fetch(get('/plain-empty'));

    expect(response.status).toBe(403);
    await expectEnvelope(response, {
      error: 'PERMISSION_DENIED',
      message: 'Forbidden',
      guidance: 'requestPermission',
    });
  });

  it('keeps an unmapped status and labels it by its class', async () => {
    const response = await fetch(get('/plain-unmapped'));

    expect(response.status).toBe(418);
    await expectEnvelope(response, { error: 'BAD_REQUEST', message: 'Short and stout' });
  });

  it('keeps the non-body headers of a plain HTTPException response but answers JSON', async () => {
    const response = await fetch(get('/plain-with-res'));

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect(response.headers.get('content-language')).toBeNull();
    await expectEnvelope(response, { error: 'AUTHENTICATION_FAILED', message: 'Unauthorized' });
  });

  it('stamps the request id on a makeError response', async () => {
    const response = await fetch(get('/app-error'));

    expect(response.status).toBe(404);
    await expectEnvelope(response, {
      error: 'RESOURCE_NOT_FOUND',
      message: 'Library owner mismatch',
    });
  });

  it('stamps the request id on a translated Prisma error', async () => {
    const response = await fetch(get('/prisma-missing'));

    expect(response.status).toBe(404);
    await expectEnvelope(response, { message: 'Resource not found' });
  });

  it('answers a findForUpdate key-lock timeout as a retriable conflict', async () => {
    const response = await fetch(get('/find-for-update-timeout'));

    expect(response.status).toBe(409);
    await expectEnvelope(response, {
      error: 'CONFLICT',
      message: 'Another request is writing this record; please retry',
    });
  });

  it('answers a lost lock lease as a retriable conflict', async () => {
    const response = await fetch(get('/lock-lost'));

    expect(response.status).toBe(409);
    await expectEnvelope(response, {
      error: 'CONFLICT',
      message: 'Lost the lock guarding this write; please retry',
    });
  });

  it('answers an AttributeValidationError as 422 with structured issues', async () => {
    const response = await fetch(get('/attribute-invalid'));

    expect(response.status).toBe(422);
    await expectEnvelope(response, {
      error: 'VALIDATION_ERROR',
      message: 'Expected finite number',
      details: [
        { code: 'invalid_attribute_type', message: 'Expected finite number', path: ['value'] },
      ],
    });
  });

  it('answers an S3 not-found error as 404 and keeps NoSuchBucket as a reported 500', async () => {
    const response = await fetch(get('/storage-missing'));

    expect(response.status).toBe(404);
    await expectEnvelope(response, {
      error: 'RESOURCE_NOT_FOUND',
      message: 'Stored object not found',
    });

    const bucketResponse = await fetch(get('/storage-missing-bucket'));
    expect(bucketResponse.status).toBe(500);
  });

  it('answers RawWhereError(invalid_value) as 400 and keeps other RawWhereError codes as 500', async () => {
    const invalidValue = await fetch(get('/raw-where-invalid-value'));
    expect(invalidValue.status).toBe(400);
    await expectEnvelope(invalidValue, {
      error: 'BAD_REQUEST',
      message: 'Invalid query parameters',
    });

    const internalError = await fetch(get('/raw-where-internal'));
    expect(internalError.status).toBe(500);
  });

  it('stamps the request id on the generic 500', async () => {
    const response = await fetch(get('/raw'));

    expect(response.status).toBe(500);
    await expectEnvelope(response, { error: 'SERVER_ERROR', message: 'boom' });
  });

  it('maps ApiError to its status and rewrites upstream 401 to 502', async () => {
    const conflict = await fetch(get('/api-error-conflict'));
    expect(conflict.status).toBe(409);
    await expectEnvelope(conflict, { error: 'CONFLICT', message: 'renewal_rejected' });

    const upstream401 = await fetch(get('/api-error-upstream-401'));
    expect(upstream401.status).toBe(502);
    await expectEnvelope(upstream401, { error: 'BAD_GATEWAY', message: 'provider_rejected' });
  });

  it('stamps the request id on an unmatched route', async () => {
    const response = await fetch(get('/nowhere'));

    expect(response.status).toBe(404);
    const body = await parseErrorBody(response);
    expect(body).toMatchObject({ error: 'RESOURCE_NOT_FOUND' });
    expect(body.requestId).toEqual(expect.any(String));
  });
});
