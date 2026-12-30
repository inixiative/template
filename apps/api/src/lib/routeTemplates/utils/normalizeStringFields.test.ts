/**
 * @atlas
 * @kind test
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { sanitizeRequestSchema } from '#/lib/routeTemplates/utils/sanitizeRequestSchema';

describe('sanitizeRequestSchema string normalization', () => {
  it('trims plain strings before validation and turns empty nullable strings into null', () => {
    const schema = sanitizeRequestSchema(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        description: z.string().max(500).nullable().optional(),
        website: z.url().nullable().optional(),
        locale: z.string().default('en'),
      }),
    );

    expect(
      schema.parse({
        name: '  Core API  ',
        description: '   ',
        website: '',
      }),
    ).toEqual({
      name: 'Core API',
      description: null,
      website: null,
      locale: 'en',
    });

    expect(
      schema.parse({
        name: 'Core API',
        description: '  Main service  ',
        website: '  https://example.com  ',
      }),
    ).toEqual({
      name: 'Core API',
      description: 'Main service',
      website: 'https://example.com',
      locale: 'en',
    });

    expect(schema.safeParse({ name: '   ' }).success).toBe(false);
    expect(schema.parse({ name: 'Core API' })).toEqual({
      name: 'Core API',
      locale: 'en',
    });
  });

  it('normalizes nested objects and arrays without dropping refinements and handles double sanitize', () => {
    const nestedProject = sanitizeRequestSchema(
      z.object({
        name: z.string().min(1),
        description: z.string().nullable().optional(),
      }),
    );
    const schema = sanitizeRequestSchema(
      z.object({
        project: nestedProject.refine((value) => value.name !== 'forbidden').optional(),
        tags: z.array(z.string().min(1)).min(1).optional(),
      }),
    );

    expect(
      schema.parse({
        project: { name: '  Alpha  ', description: '  ' },
        tags: ['  one ', ' two '],
      }),
    ).toEqual({
      project: { name: 'Alpha', description: null },
      tags: ['one', 'two'],
    });

    expect(schema.safeParse({ project: { name: '  forbidden  ' } }).success).toBe(false);
    expect(schema.safeParse({ tags: ['   '] }).success).toBe(false);
    expect(schema.safeParse({ tags: [] }).success).toBe(false);
  });

  it('preserves sensitive fields, password fields, and raw mjml content untouched', () => {
    const schema = sanitizeRequestSchema(
      z.object({
        name: z.string().min(1),
        password: z.string().min(1),
        currentPassword: z.string().min(1),
        newPassword: z.string().min(1),
        mjml: z.string().min(1),
      }),
    );

    expect(
      schema.parse({
        name: '  Alice  ',
        password: '  pass with spaces  ',
        currentPassword: '  old  ',
        newPassword: '  new  ',
        mjml: ' — The Team\n',
      }),
    ).toEqual({
      name: 'Alice',
      password: '  pass with spaces  ',
      currentPassword: '  old  ',
      newPassword: '  new  ',
      mjml: ' — The Team\n',
    });
  });

  it('emits identical JSON Schema for normalized fields', () => {
    const raw = z.object({
      name: z.string().min(1).max(120).describe('Project name'),
      description: z.string().max(500).nullable().optional().describe('Optional description'),
      locale: z.string().default('en'),
    });
    const sanitized = sanitizeRequestSchema(raw);

    expect(z.toJSONSchema(sanitized, { io: 'input' })).toEqual(
      z.toJSONSchema(raw, { io: 'input' }),
    );
  });
});
