import { describe, expect, it } from 'bun:test';
import { app } from '#/app';
import {
  type SelfAuthorizedRouteCategory,
  selfAuthorizedRoutes,
} from '#/modules/selfAuthorizedRoutes';

type Operation = {
  operationId?: string;
  security?: Array<Record<string, unknown>>;
  'x-forbid-tokens'?: boolean;
  'x-forbid-jwt'?: boolean;
  'x-forbid-spoof'?: boolean;
  'x-forbid-batch'?: boolean;
  'x-require-recent-two-factor'?: boolean;
  'x-permission'?: unknown;
  'x-submodel-permission'?: unknown;
  'x-authenticated'?: boolean;
  'x-public'?: boolean;
  'x-self-authorized'?: SelfAuthorizedRouteCategory;
};

type Spec = {
  components?: { securitySchemes?: Record<string, Record<string, unknown>> };
  paths?: Record<string, Record<string, Operation>>;
};

const AUTHORIZATION_EXTENSIONS = [
  'x-permission',
  'x-submodel-permission',
  'x-authenticated',
  'x-public',
  'x-self-authorized',
] as const;
const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

const expectedSchemes = (path: string, op: Operation): string[] => {
  if (path.startsWith('/api/internal')) return ['internalSecret'];
  const schemes: string[] = [];
  if (!op['x-forbid-jwt']) schemes.push('userJwt');
  if (!op['x-forbid-tokens']) schemes.push('apiToken');
  return schemes;
};

const fetchSpec = async (): Promise<Spec> => {
  const res = await app.request('/openapi/docs');
  expect(res.status).toBe(200);
  return (await res.json()) as Spec;
};

const operations = (spec: Spec) =>
  Object.entries(spec.paths ?? {}).flatMap(([path, item]) =>
    METHODS.filter((method) => item[method]).map((method) => ({
      path,
      method,
      op: item[method] as Operation,
    })),
  );

describe('OpenAPI security', () => {
  it('publishes the three credential schemes the API accepts', async () => {
    const spec = await fetchSpec();
    const schemes = spec.components?.securitySchemes ?? {};

    expect(Object.keys(schemes).sort()).toEqual(['apiToken', 'internalSecret', 'userJwt']);
    expect(schemes.userJwt).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(schemes.apiToken).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(schemes.internalSecret).toMatchObject({
      type: 'apiKey',
      in: 'header',
      name: 'x-internal-secret',
    });
  });

  it('declares security on every operation, matching its middleware and x-forbid-* extensions', async () => {
    const spec = await fetchSpec();
    const registered = Object.keys(spec.components?.securitySchemes ?? {});
    const all = operations(spec);

    expect(all.length).toBeGreaterThan(0);

    const wrong = all
      .map(({ path, method, op }) => {
        const expectedSecurity = expectedSchemes(path, op).map((name) => ({
          [name]: [],
        }));
        const ok =
          Array.isArray(op.security) &&
          JSON.stringify(op.security) === JSON.stringify(expectedSecurity);
        return ok
          ? null
          : `${method.toUpperCase()} ${path} (${op.operationId}): expected ${JSON.stringify(expectedSecurity)}, got ${JSON.stringify(op.security)}`;
      })
      .filter((entry): entry is string => entry !== null);

    expect(wrong).toEqual([]);
    expect(spec.paths?.['/api/v1/me/twoFactor/verify']?.post).toMatchObject({
      security: [{ userJwt: [] }],
      'x-forbid-tokens': true,
      'x-forbid-batch': true,
    });
    expect(spec.paths?.['/api/v1/me/twoFactor/totp/start']?.post).toMatchObject({
      security: [{ userJwt: [] }],
      'x-forbid-tokens': true,
      'x-forbid-spoof': true,
      'x-forbid-batch': true,
      'x-require-recent-two-factor': true,
    });

    const unregistered = all
      .flatMap(({ path, op }) =>
        (op.security ?? []).flatMap((requirement) =>
          Object.keys(requirement).map((name) => ({ path, name })),
        ),
      )
      .filter(({ name }) => !registered.includes(name));

    expect(unregistered).toEqual([]);
  });

  it('has every non-admin, non-internal operation declare exactly one authorization extension and match selfAuthorizedRoutes', async () => {
    const spec = await fetchSpec();
    const all = operations(spec);
    const adminOrInternalOperations = all.filter(
      ({ path }) => path.startsWith('/api/admin') || path.startsWith('/api/internal'),
    );
    const nonAdminOrInternalOperations = all.filter(
      ({ path }) => !path.startsWith('/api/admin') && !path.startsWith('/api/internal'),
    );

    const leakedAdminOrInternalExtensions = adminOrInternalOperations
      .map(({ path, method, op }) => {
        const present = AUTHORIZATION_EXTENSIONS.filter((extension) => extension in op);
        return present.length === 0
          ? null
          : `${method.toUpperCase()} ${path} (${op.operationId}): admin/internal operation must not carry ${JSON.stringify(present)}`;
      })
      .filter((entry): entry is string => entry !== null);
    expect(leakedAdminOrInternalExtensions).toEqual([]);

    const operationIds = nonAdminOrInternalOperations.map(({ op }) => op.operationId);
    expect(operationIds.filter((id) => !id)).toEqual([]);
    expect(new Set(operationIds).size).toBe(operationIds.length);

    const invalidDeclarations = nonAdminOrInternalOperations
      .map(({ path, method, op }) => {
        const present = AUTHORIZATION_EXTENSIONS.filter((extension) => extension in op);
        if (present.length !== 1) {
          return `${method.toUpperCase()} ${path} (${op.operationId}): expected 1 authorization extension, got ${JSON.stringify(present)}`;
        }
        const extension = present[0];
        if (op[extension] === undefined) {
          return `${method.toUpperCase()} ${path} (${op.operationId}): ${extension} is undefined`;
        }
        if (extension === 'x-public' && op['x-public'] !== true) {
          return `${method.toUpperCase()} ${path} (${op.operationId}): x-public must be true`;
        }
        if (extension === 'x-authenticated' && op['x-authenticated'] !== true) {
          return `${method.toUpperCase()} ${path} (${op.operationId}): x-authenticated must be true`;
        }
        return null;
      })
      .filter((entry): entry is string => entry !== null);
    expect(invalidDeclarations).toEqual([]);

    expect(
      nonAdminOrInternalOperations
        .filter(({ op }) => op['x-authenticated'] === true)
        .map(({ op }) => op.operationId)
        .sort(),
    ).toEqual(['batchExecute', 'identifyRead']);
    expect(
      nonAdminOrInternalOperations
        .filter(({ op }) => op['x-public'] === true)
        .map(({ op }) => op.operationId)
        .sort(),
    ).toEqual([
      'authProviderReadMany',
      'billingAccountInfo',
      'contactInfo',
      'emailTemplateInfo',
      'inquiryInfo',
      'organizationRead',
      'organizationReadAuthProvider',
      'segmentInfo',
      'settingInfo',
      'spaceRead',
      'webhookSubscriptionInfo',
    ]);

    const selfAuthorizedInSpec = nonAdminOrInternalOperations
      .filter(({ op }) => 'x-self-authorized' in op)
      .map(({ op }) => [op.operationId as string, op['x-self-authorized']] as const)
      .sort(([a], [b]) => a.localeCompare(b));
    const selfAuthorizedExpected = Object.entries(selfAuthorizedRoutes)
      .map(([id, entry]) => [id, entry.category] as const)
      .sort(([a], [b]) => a.localeCompare(b));

    expect(selfAuthorizedInSpec).toEqual(selfAuthorizedExpected);
    expect(
      Object.entries(selfAuthorizedRoutes)
        .filter(([, entry]) => !entry.reason.trim())
        .map(([id]) => id),
    ).toEqual([]);
  });

  it('publishes x-require-recent-two-factor: true on every route that requires recent 2FA', async () => {
    const spec = await fetchSpec();
    const all = operations(spec);

    const invalid = all
      .filter(
        ({ op }) =>
          'x-require-recent-two-factor' in op && op['x-require-recent-two-factor'] !== true,
      )
      .map(({ op }) => op.operationId);
    expect(invalid).toEqual([]);

    const recentTwoFactorOperations = all.filter(
      ({ op }) => op['x-require-recent-two-factor'] === true,
    );

    const incompatible = recentTwoFactorOperations
      .filter(
        ({ path, op }) =>
          op['x-forbid-tokens'] !== true ||
          op['x-forbid-jwt'] === true ||
          op['x-public'] === true ||
          path.startsWith('/api/internal'),
      )
      .map(({ op }) => op.operationId);
    expect(incompatible).toEqual([]);

    const recentTwoFactorOperationIds = recentTwoFactorOperations
      .map(({ op }) => op.operationId)
      .sort();

    expect(recentTwoFactorOperationIds).toEqual([
      'adminUserResetTwoFactor',
      'meChangePassword',
      'meRedact',
      'meTwoFactorBackupCodesRegenerate',
      'meTwoFactorPasskeyConfirm',
      'meTwoFactorPasskeyDelete',
      'meTwoFactorPasskeyOptions',
      'meTwoFactorTotpConfirm',
      'meTwoFactorTotpDisable',
      'meTwoFactorTotpStart',
    ]);
  });
});
