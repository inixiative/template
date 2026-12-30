import { afterEach, describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { db } from '@template/db';
import { cleanupTouchedTables, createUser } from '@template/db/test';
import { API_VERSION_HEADER } from '@template/shared/utils/apiVersionHeader';
import { app as productionApp } from '#/app';
import { validationDefaultHook } from '#/lib/openapi/validationDefaultHook';
import { actionRoute, readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { createBearerToken } from '#tests/utils/createBearerToken';
import { get, parseErrorBody, post } from '#tests/utils/request';

const probeResponse = z.object({ accepted: z.boolean() });

const bodyProbeRoute = actionRoute({
  model: Modules.user,
  action: 'probeBody',
  skipId: true,
  public: true,
  bodySchema: z.object({ email: z.email() }),
  responseSchema: probeResponse,
});

const queryProbeRoute = readRoute({
  model: Modules.user,
  skipId: true,
  public: true,
  query: z.object({ email: z.email() }),
  responseSchema: probeResponse,
});

const mountProbes: MountFn = (router) => {
  router.openapi(bodyProbeRoute, (c) => c.json({ data: { accepted: true } }, 200));
  router.openapi(queryProbeRoute, (c) => c.json({ data: { accepted: true } }, 200));
};

const expectValidationEnvelope = async (response: Response) => {
  expect(response.status).toBe(422);
  const body = await parseErrorBody(response);
  expect(body).toMatchObject({
    error: 'VALIDATION_ERROR',
    message: 'Validation failed',
    guidance: 'fixInput',
    fieldErrors: { email: [expect.any(String)] },
  });
  expect(body.requestId).toEqual(expect.any(String));
  expect(body).not.toHaveProperty('success');
};

describe('validationDefaultHook', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('is the production root default hook', () => {
    expect(productionApp.defaultHook).toBe(validationDefaultHook);
  });

  it('answers a validation failure on a production module route with the 422 envelope', async () => {
    const { entity: user } = await createUser();
    const { authorization } = await createBearerToken(user);

    const response = await productionApp.fetch(
      post(
        '/api/v1/me/contacts',
        {
          type: 'email',
          value: { address: 'a@example.com' },
          permissionRules: { read: { foo: 'bar' } },
        },
        { authorization },
      ),
    );

    expect(response.status).toBe(422);
    const body = await parseErrorBody(response);
    expect(body).toMatchObject({ error: 'VALIDATION_ERROR', message: 'Validation failed' });
    expect(Object.keys(body.fieldErrors ?? {}).length).toBeGreaterThan(0);
    expect(response.headers.get('request-id')).toBe(body.requestId);
    expect(response.headers.get(API_VERSION_HEADER)).toBeTruthy();
  });

  it('answers a body validation failure with the 422 envelope', async () => {
    const { fetch } = createTestApp({ mount: [mountProbes] });

    await expectValidationEnvelope(await fetch(post('/probeBody', { email: 'nope' })));
  });

  it('answers a query validation failure with the 422 envelope', async () => {
    const { fetch } = createTestApp({ mount: [mountProbes] });

    await expectValidationEnvelope(await fetch(get('/?email=nope')));
  });
});
