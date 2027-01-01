/**
 * @atlas
 * @kind module
 * @partOf feature:credentials
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const credentialRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(credentialRouter, import.meta.dirname);
