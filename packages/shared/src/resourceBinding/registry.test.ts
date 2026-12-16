import { describe, expect, it } from 'bun:test';
import {
  isResourceBindingContentTypeAllowed,
  publicResourceBindingTypes,
  RESOURCE_BINDING_TYPES,
  resourceBindingTypeDefinition,
} from '@template/shared/resourceBinding/registry';

describe('resourceBinding registry', () => {
  it('resolves registered binding types and rejects unknown keys including prototype properties', () => {
    expect(resourceBindingTypeDefinition('logo')?.cardinality).toBe('single');
    expect(resourceBindingTypeDefinition('unknown')).toBeNull();
    expect(resourceBindingTypeDefinition('toString')).toBeNull();
  });

  it('lists public binding types', () => {
    expect(publicResourceBindingTypes).toEqual(['avatar', 'logo', 'banner']);
  });

  it('checks normalized content types with parameters and allows any when prefixes are omitted', () => {
    expect(isResourceBindingContentTypeAllowed(RESOURCE_BINDING_TYPES.logo, 'image/png')).toBe(
      true,
    );
    expect(
      isResourceBindingContentTypeAllowed(
        RESOURCE_BINDING_TYPES.logo,
        ' IMAGE/SVG+XML; charset=utf-8 ',
      ),
    ).toBe(true);
    expect(
      isResourceBindingContentTypeAllowed(RESOURCE_BINDING_TYPES.logo, 'application/pdf'),
    ).toBe(false);
    expect(
      isResourceBindingContentTypeAllowed(RESOURCE_BINDING_TYPES.tracking, 'application/pdf'),
    ).toBe(true);
  });
});
