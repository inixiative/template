import { describe, expect, it } from 'bun:test';
import { advancedSearchSchemaForFields } from '#/lib/routeTemplates/searchSchema';

describe('advancedSearchSchemaForFields', () => {
  it('should accept any string keys (validation happens in searchToPrismaWhere)', () => {
    const schema = advancedSearchSchemaForFields(['name', 'email']);
    const result = schema.safeParse({ name: 'john', other: 'field' });

    expect(result.success).toBe(true);
  });
});
