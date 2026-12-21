/**
 * @atlas
 * @kind route
 * @uses primitive:errors
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import type { AppEnv } from '#/types/appEnv';

export const internalRouter = new OpenAPIHono<AppEnv>();

internalRouter.use('*', validateInternalSecret);

internalRouter.get('/health', (c) => c.json({ status: 'ok' }));
