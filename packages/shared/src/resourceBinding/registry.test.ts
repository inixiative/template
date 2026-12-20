import { describe, expect, it } from 'bun:test';
import {
  isHttpsUrl,
  isResourceBindingContentTypeAllowed,
  publicResourceBindingTypes,
  RESOURCE_BINDING_TYPES,
  type ResourceBindingTypeDefinition,
  resourceBindingTypeDefinition,
} from '@template/shared/resourceBinding/registry';

describe('resourceBinding registry', () => {
  it('resolves registered binding types and rejects unknown keys including prototype properties', () => {
    expect(resourceBindingTypeDefinition('logo')?.cardinality).toBe('single');
    expect(resourceBindingTypeDefinition('avatar')?.targetModels).toEqual([
      'User',
      'OrganizationUser',
      'SpaceUser',
    ]);
    expect(resourceBindingTypeDefinition('unknown')).toBeNull();
    expect(resourceBindingTypeDefinition('toString')).toBeNull();
  });

  it('lists public binding types', () => {
    expect(publicResourceBindingTypes).toEqual(['avatar', 'logo', 'banner']);
  });

  it('validates https URLs without throwing on malformed input', () => {
    expect(isHttpsUrl('https://cdn.example.com/logo.png')).toBe(true);
    expect(isHttpsUrl('http://cdn.example.com/logo.png')).toBe(false);
    expect(isHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpsUrl('not a url')).toBe(false);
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
    const unrestricted: ResourceBindingTypeDefinition = {
      targetModels: ['Organization'],
      cardinality: 'many',
      accepts: { kinds: ['file', 'folder'], allowUrl: true },
      requiresPublic: false,
    };
    expect(isResourceBindingContentTypeAllowed(unrestricted, 'application/pdf')).toBe(true);
  });
});
