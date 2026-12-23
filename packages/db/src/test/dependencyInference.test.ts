import { describe, expect, it } from 'bun:test';
import { inferDependencies, mergeDependencies } from '@template/db/test/dependencyInference';

describe('inferDependencies', () => {
  it.each(['User', 'Organization'] as const)('%s - no dependencies', (model) => {
    expect(Object.keys(inferDependencies(model)).length).toBe(0);
  });

  it.each([
    ['Session', { user: { modelName: 'User', foreignKey: { id: 'userId' }, required: true } }],
    [
      'OrganizationUser',
      { user: { modelName: 'User' }, organization: { modelName: 'Organization' } },
    ],
    ['Token', { user: { required: false }, organization: { required: false } }],
    ['WebhookSubscription', { user: { required: false }, organization: { required: false } }],
    [
      'WebhookEvent',
      {
        webhookSubscription: {
          modelName: 'WebhookSubscription',
          foreignKey: { id: 'webhookSubscriptionId' },
          required: true,
        },
      },
    ],
  ] as const)('%s - infers its relations, and which are required', (model, expected) => {
    expect(inferDependencies(model)).toMatchObject(expected);
  });
});

describe('mergeDependencies', () => {
  it('removes inferred dependency with null', () => {
    const deps = mergeDependencies('Session', { user: null });
    expect(deps.user).toBeUndefined();
  });

  it('overrides inferred dependency', () => {
    const deps = mergeDependencies('Session', { user: { required: false } });
    expect(deps.user.required).toBe(false);
    expect(deps.user.modelName).toBe('User');
  });

  it('adds manual dependency', () => {
    const deps = mergeDependencies('User', {
      parent: { modelName: 'User', foreignKey: { id: 'parentId' }, required: false },
    });
    expect(deps.parent).toBeDefined();
    expect(deps.parent.modelName).toBe('User');
    expect(deps.parent.foreignKey).toEqual({ id: 'parentId' });
  });

  it('throws if manual dep missing required fields', () => {
    expect(() => {
      mergeDependencies('User', {
        parent: { required: false },
      });
    }).toThrow('must specify modelName and foreignKey');
  });
});
