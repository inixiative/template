import { describe, expect, it } from 'bun:test';
import { resourceBindingType } from '@template/shared/resourceBinding';

describe('resourceBindingType', () => {
  it('finds a type only on a model that supports it', () => {
    expect(resourceBindingType('Organization', 'logo')?.isUnique).toBe(true);
    expect(resourceBindingType('User', 'logo')).toBeUndefined();
    expect(resourceBindingType('Organization', 'toString')).toBeUndefined();
    expect(resourceBindingType(null, null)).toBeUndefined();
  });
});
