/**
 * @atlas
 * @kind entrypoint
 * @uses primitive:routeTemplates
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { once } from 'es-toolkit';
import { registerSecuritySchemes } from '#/lib/auth/securitySchemes';
import { validationDefaultHook } from '#/lib/openapi/validationDefaultHook';
import { errorHandlerMiddleware } from '#/middleware/error/errorHandlerMiddleware';
import { notFoundHandlerMiddleware } from '#/middleware/error/notFoundHandlerMiddleware';
import { telemetryMiddleware } from '#/middleware/telemetryMiddleware';
import { OpenApiTags } from '#/modules/openApiTags';
import { routes } from '#/routes';
import type { AppEnv } from '#/types/appEnv';

export const app = new OpenAPIHono<AppEnv>({ defaultHook: validationDefaultHook });

app.use('*', telemetryMiddleware);

// Make app available in context
app.use('*', (c, next) => {
  c.set('app', app);
  return next();
});

// Error handling
app.onError(errorHandlerMiddleware);

// Mount all routes
app.route('/', routes);

// OpenAPI
registerSecuritySchemes(app);
export const openApiDocumentJson = once(() =>
  JSON.stringify(
    app.getOpenAPI31Document({
      openapi: '3.1.0',
      info: { title: `${process.env.PROJECT_NAME ?? 'Template'} API`, version: '0.1.0' },
      tags: Object.values(OpenApiTags).map((name) => ({ name })),
    }),
  ),
);
app.get('/openapi/docs', (c) =>
  c.body(openApiDocumentJson(), 200, { 'Content-Type': 'application/json' }),
);

// Not found (must be last)
app.notFound(notFoundHandlerMiddleware);
