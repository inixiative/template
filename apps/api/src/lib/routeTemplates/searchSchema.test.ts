import { describe, expect, it } from 'bun:test';
import { advancedSearchSchemaForFields } from '#/lib/routeTemplates/searchSchema';

describe('advancedSearchSchemaForFields', () => {
  it('should accept any string keys (validation happens in searchToPrismaWhere)', () => {
    const schema = advancedSearchSchemaForFields(['name', 'email']);

    expect(schema.parse({ name: 'john', 'user.email': 'a@x.com' })).toEqual({
      name: 'john',
      'user.email': 'a@x.com',
    });
    expect(schema.parse({})).toEqual({});
  });
});
