import { describe, expect, it } from 'bun:test';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import {
  childRelations,
  exemptRelations,
  parentRelations,
} from '#/hooks/softDeleteCascade/childRelations';
import { reviveGraphCycle, reviveOrder } from '#/hooks/softDeleteCascade/reviveGraph';

describe('childRelations', () => {
  it('a polymorphic arm reaches only the rows of its own arm, though a deeper arm shares its keys', () => {
    const entitlementArms = childRelations('OrganizationUser')
      .filter(({ model }) => model === 'Entitlement')
      .map(({ fromFields, arm }) => ({ fromFields, arm }));
    expect(entitlementArms).toEqual([
      {
        fromFields: ['targetOrganizationId', 'targetUserId'],
        arm: { targetModel: 'OrganizationUser' },
      },
    ]);
  });

  it('a plain relation carries no arm', () => {
    const spaceUsers = childRelations('OrganizationUser').find(
      ({ model }) => model === 'SpaceUser',
    );
    expect(spaceUsers?.arm).toEqual({});
  });

  it('parentRelations exposes all non-exempt parents for a multi-parent model', () => {
    const parentModels = parentRelations('ProjectIntegrationResource')
      .map((parent) => parent.parentModel)
      .sort();
    expect(parentModels).toEqual(['IntegrationResource', 'Project', 'ProjectIntegration']);
  });

  it('reviveOrder places all parents before their multi-parent children', () => {
    const order = reviveOrder();
    expect(order.indexOf('ProjectIntegration')).toBeGreaterThan(order.indexOf('Integration'));
    expect(order.indexOf('ProjectIntegration')).toBeGreaterThan(order.indexOf('Project'));
    expect(order.indexOf('IntegrationResource')).toBeGreaterThan(order.indexOf('Integration'));
    expect(order.indexOf('ProjectIntegrationResource')).toBeGreaterThan(
      order.indexOf('ProjectIntegration'),
    );
    expect(order.indexOf('ProjectIntegrationResource')).toBeGreaterThan(
      order.indexOf('IntegrationResource'),
    );

    expect(order.indexOf('SpaceUser')).toBeGreaterThan(order.indexOf('OrganizationUser'));
    expect(order.indexOf('SpaceUser')).toBeGreaterThan(order.indexOf('Space'));
    expect(order.indexOf('Artifact')).toBeGreaterThan(order.indexOf('SpaceUser'));
    expect(order.indexOf('ArtifactPermission')).toBeGreaterThan(order.indexOf('Artifact'));
  });

  it('reviveOrder excludes SKIP_REVIVE, HARD_DELETE_ON_TOMBSTONE, and CLOSE_ON_PARENT_DELETE models', () => {
    const order = reviveOrder();
    expect(order).not.toContain('Token');
    expect(order).not.toContain('Session');
    expect(order).not.toContain('Inquiry');
  });

  it('reviveGraphCycle reports an acyclic revivable schema graph', () => {
    expect(reviveGraphCycle()).toBeNull();
  });

  it('exemptRelations is the exact CASCADE_EXEMPT complement of childRelations', () => {
    expect(
      exemptRelations('Project')
        .map((rel) => `${rel.model}.${rel.field}`)
        .sort(),
    ).toEqual(['Entitlement.sourceProject', 'RuleReference.targetProject']);
    expect(
      exemptRelations('Artifact')
        .map((rel) => `${rel.model}.${rel.field}`)
        .sort(),
    ).toEqual(['ResourceBinding.sourceArtifact']);
  });

  it('childDeleteAction classifies close, hardDelete, tombstone, and leave consistently', () => {
    expect(childDeleteAction('Inquiry')).toBe('close');
    expect(childDeleteAction('WebhookSubscription')).toBe('hardDelete');
    expect(childDeleteAction('Project')).toBe('tombstone');
    expect(childDeleteAction('AuditLog')).toBe('leave');
  });
});
