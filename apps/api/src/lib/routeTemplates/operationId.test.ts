import { expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import {
  actionRoute,
  createRoute,
  deleteRoute,
  readRoute,
  updateRoute,
} from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

const project = { model: Modules.project, responseSchema: z.object({ id: z.string() }) };

it('derives an operation ID when the caller omits it', () => {
  expect(readRoute(project).operationId).toBe('projectRead');
});

it('keeps an explicit operation ID in every route template', () => {
  const args = { ...project, operationId: 'projectOverview' };
  expect(readRoute(args).operationId).toBe(args.operationId);
  expect(createRoute(args).operationId).toBe(args.operationId);
  expect(updateRoute(args).operationId).toBe(args.operationId);
  expect(deleteRoute(args).operationId).toBe(args.operationId);
  expect(actionRoute({ ...args, action: 'publish' }).operationId).toBe(args.operationId);
});
