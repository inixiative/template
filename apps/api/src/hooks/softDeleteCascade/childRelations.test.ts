import { describe, expect, it } from 'bun:test';
import { cascadesInto, childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import {
  cascadeExemptRelations,
  childRelations,
  parentRelations,
} from '#/hooks/softDeleteCascade/childRelations';
import { cascadeOrder, reviveGraphCycle, reviveOrder } from '#/hooks/softDeleteCascade/reviveGraph';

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

  it('reviveGraphCycle is null and cascadeOrder orders the acyclic schema graph', () => {
    expect(reviveGraphCycle()).toBeNull();
    const order = cascadeOrder();
    expect(order.indexOf('Token')).toBeGreaterThan(order.indexOf('Integration'));
    expect(order.indexOf('Entitlement')).toBeGreaterThan(order.indexOf('Token'));
    expect(order.indexOf('Inquiry')).toBeGreaterThan(order.indexOf('Token'));
  });

  it('cascadeExemptRelations is the exact CASCADE_EXEMPT complement of childRelations', () => {
    expect(
      cascadeExemptRelations('Project')
        .map((relation) => `${relation.model}.${relation.field}`)
        .sort(),
    ).toEqual(['Entitlement.sourceProject', 'RuleReference.targetProject']);
    expect(
      cascadeExemptRelations('Artifact')
        .map((relation) => `${relation.model}.${relation.field}`)
        .sort(),
    ).toEqual(['ResourceBinding.sourceArtifact']);
  });

  it('childDeleteAction and cascadesInto classify close, hardDelete, tombstone, and leave consistently', () => {
    expect(childDeleteAction('Inquiry').kind).toBe('close');
    expect(childDeleteAction('WebhookSubscription').kind).toBe('hardDelete');
    expect(childDeleteAction('Project').kind).toBe('tombstone');
    expect(childDeleteAction('AuditLog').kind).toBe('leave');

    expect(cascadesInto('WebhookSubscription', 'WebhookEvent')).toBe(true);
    expect(cascadesInto('WebhookSubscription', 'Project')).toBe(false);
    expect(cascadesInto('Organization', 'Project')).toBe(true);
    expect(cascadesInto('Inquiry', 'AuditLog')).toBe(false);
    expect(cascadesInto('Organization', 'AuditLog')).toBe(false);
  });
});
