/**
 * @atlas
 * @kind service
 * @partOf infrastructure:observability
 * @uses none
 */
import {
  captureTraceContext,
  recordDuration,
  SpanKind,
  SpanStatusCode,
  withRemoteTrace,
  withSpan,
} from '@template/shared/telemetry';
import { maxBy } from 'es-toolkit';
import type { Context, MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import { METHOD_NAME_ALL } from 'hono/router';
import { makeRouteMatcher } from '#/lib/http/routeMatcher';
import type { AppEnv } from '#/types/appEnv';

const isTelemetryExcludedRoute = makeRouteMatcher([
  ['*', '/health*'],
  ['*', '/api/telemetry/browser'],
]);

const handlingRoutePath = (c: Context): string => {
  const routes = matchedRoutes(c);
  const route =
    routes.find(({ method }) => method !== METHOD_NAME_ALL) ??
    maxBy(routes, ({ path }) => path.length);
  return route && route.path !== '/*' ? route.path : 'unmatched';
};

export const telemetryMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (isTelemetryExcludedRoute(c.req.method, c.req.path)) return next();
  const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(c.req.method)
    ? c.req.method
    : '_OTHER';
  return withRemoteTrace(
    {
      traceparent: c.req.header('traceparent') ?? '',
      tracestate: c.req.header('tracestate') ?? '',
    },
    () =>
      withSpan(method, { kind: SpanKind.SERVER }, async (span) => {
        const start = performance.now();
        const traceparent = captureTraceContext().traceparent;
        if (traceparent) c.header('traceparent', traceparent);
        try {
          await next();
        } finally {
          const route = handlingRoutePath(c);
          const attributes = {
            'http.request.method': method,
            'http.route': route,
            'http.response.status_code': c.res.status,
          };
          span.updateName(`${method} ${route}`);
          span.setAttributes(attributes);
          if (c.get('requestId')) span.setAttribute('request.id', c.get('requestId'));
          if (c.res.status >= 500 || c.error) span.setStatus({ code: SpanStatusCode.ERROR });
          recordDuration(
            'http.server.request.duration',
            (performance.now() - start) / 1000,
            attributes,
          );
        }
      }),
  );
};
