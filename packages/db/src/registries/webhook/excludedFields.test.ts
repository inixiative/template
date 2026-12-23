import { describe, expect, it } from 'bun:test';
import { WEBHOOK_EXCLUDED_FIELDS } from '@template/db/registries';

describe('WEBHOOK_EXCLUDED_FIELDS', () => {
  it('keeps every arm of a model that sits in more than one', () => {
    expect(WEBHOOK_EXCLUDED_FIELDS.User).toEqual(
      expect.arrayContaining(['lastLoginAt', 'platformRole']),
    );
  });
});
