import { describe, expect, it } from 'bun:test';
import { pseudoRecord } from '@template/db/utils/pseudoRecord';

describe('pseudoRecord', () => {
  it('sets id to empty string and accepts both ModelName and AccessorName', () => {
    const byModel = pseudoRecord('Artifact', { kind: 'file', ownerModel: 'User', userId: 'u1' });
    const byAccessor = pseudoRecord('artifact', { kind: 'file', ownerModel: 'User', userId: 'u1' });

    expect(byModel).toEqual({
      id: '',
      kind: 'file',
      ownerModel: 'User',
      userId: 'u1',
    });
    expect(byAccessor).toEqual(byModel);
  });

  it('leaves omitted database-defaulted and derived columns undefined so narrow entitlements fail closed', () => {
    const token = pseudoRecord('Token', { ownerModel: 'Organization', organizationId: 'org-1' });
    expect('isActive' in token).toBe(false);
    expect('full' in token).toBe(false);

    const template = pseudoRecord('EmailTemplate', {
      ownerModel: 'Organization',
      organizationId: 'org-1',
    });
    expect('kind' in template).toBe(false);
    expect('locale' in template).toBe(false);
    expect('inheritToSpaces' in template).toBe(false);

    const artifact = pseudoRecord('Artifact', { ownerModel: 'Organization', organizationId: 'o1' });
    expect('effectiveReadAccess' in artifact).toBe(false);
    expect('effectiveOperateAccess' in artifact).toBe(false);

    const setting = pseudoRecord('Setting', { resourceModel: 'Organization', resourceId: 'org-1' });
    expect('disabled' in setting).toBe(false);
  });

  it('preserves explicit null and omits undefined caller entries', () => {
    const record = pseudoRecord('Project', {
      name: 'Demo',
      organizationId: null,
      spaceId: undefined,
    });

    expect(record).toEqual({
      id: '',
      name: 'Demo',
      organizationId: null,
    });
    expect('spaceId' in record).toBe(false);
  });

  it('always forces id to empty string even when fields pass id', () => {
    expect(pseudoRecord('Project', { id: 'existing-id', name: 'Demo' })).toEqual({
      id: '',
      name: 'Demo',
    });
    expect(pseudoRecord('Project', { id: undefined, name: 'Demo' })).toEqual({
      id: '',
      name: 'Demo',
    });
  });

  it('throws on an unknown model name', () => {
    expect(() => pseudoRecord('NotAModel' as 'Project')).toThrow("Unknown model 'NotAModel'");
  });
});
