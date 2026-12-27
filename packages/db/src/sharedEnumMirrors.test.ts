import { describe, expect, it } from 'bun:test';
import {
  Provider,
  ResourceBindingTargetModel,
  Role,
  SettingResourceModel,
} from '@template/db/generated/client/enums';
import { ROLES } from '@template/shared/auth/roles';
import { INTEGRATION_ONE_PER } from '@template/shared/integrations/integrationOnePer';
import { RESOURCE_BINDING_TYPES } from '@template/shared/resourceBinding';
import { SETTING_RESOURCE_MODELS } from '@template/shared/settings';

describe('shared enum mirrors', () => {
  it('ROLES lists exactly the Prisma Role values, in order', () => {
    expect([...ROLES]).toEqual(Object.values(Role));
  });

  it('SETTING_RESOURCE_MODELS lists exactly the Prisma SettingResourceModel values, in order', () => {
    expect([...SETTING_RESOURCE_MODELS]).toEqual(Object.values(SettingResourceModel));
  });

  it('every RESOURCE_BINDING_TYPES key is a Prisma ResourceBindingTargetModel value', () => {
    const targetModels = new Set<string>(Object.values(ResourceBindingTargetModel));
    for (const targetModel of Object.keys(RESOURCE_BINDING_TYPES)) {
      expect(targetModels.has(targetModel)).toBe(true);
    }
  });

  it('every INTEGRATION_ONE_PER key is a Prisma Provider value', () => {
    const providers = new Set<string>(Object.values(Provider));
    for (const provider of Object.keys(INTEGRATION_ONE_PER)) {
      expect(providers.has(provider)).toBe(true);
    }
  });
});
