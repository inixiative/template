import { describe, expect, it } from 'bun:test';
import { DateOperator, Operator } from '@inixiative/json-rules';
import { ActorModel } from '@template/permissions/client';
import {
  grantFreeConditionOfActorRequirement,
  grantsOfActorRequirement,
} from '@template/permissions/rebac/actorRequirementParts';
import { specializeActorCondition } from '@template/permissions/rebac/specializeActorCondition';

describe('specializeActorCondition', () => {
  it('specializes own actor paths, bracket-quoted paths, and actor:Acting.model on both sides', () => {
    expect(
      specializeActorCondition(
        {
          all: [
            { field: 'actor:Acting.model', operator: Operator.equals, value: ActorModel.User },
            { field: 'actor:User["email"]', operator: Operator.equals, value: 'ada@example.com' },
          ],
        },
        ActorModel.User,
      ),
    ).toEqual({ field: 'email', operator: Operator.equals, value: 'ada@example.com' });

    expect(
      specializeActorCondition(
        { field: 'actor:Acting.model', operator: Operator.equals, value: ActorModel.User },
        ActorModel.Token,
      ),
    ).toBe(false);

    expect(
      specializeActorCondition(
        { field: 'actor:Token.name', operator: Operator.equals, path: 'actor:Acting.model' },
        ActorModel.Token,
      ),
    ).toEqual({ field: 'name', operator: Operator.equals, value: ActorModel.Token });

    expect(
      specializeActorCondition(
        { field: 'actor:Acting.model', operator: Operator.equals, path: 'actor:Token.name' },
        ActorModel.Token,
      ),
    ).toEqual({ field: 'name', operator: Operator.equals, value: ActorModel.Token });
  });

  it('over-approximates leaves without a Prisma form to true while keeping compilable siblings', () => {
    expect(
      specializeActorCondition(
        {
          all: [
            { field: 'actor:User.email', operator: Operator.exists },
            { field: 'actor:User.email', operator: Operator.matches, value: '@acme\\.com$' },
            { field: 'actor:User.email', operator: Operator.contains, value: 'ada', fuzzy: true },
            {
              field: 'actor:User.email',
              operator: Operator.contains,
              value: 'ada',
              fuzzy: { maxDistance: 1 },
            },
            { field: 'actor:User.createdAt', dateOperator: DateOperator.dayIn, value: ['monday'] },
            { field: 'actor:User.email', operator: Operator.contains, path: 'actor:User.name' },
            { field: 'actor:User.platformRole', operator: Operator.contains, value: 'admin' },
            { field: 'actor:User.email', dateOperator: DateOperator.after, value: '2026-01-01' },
            {
              field: 'actor:User.tenantPermissionRules.tags',
              operator: Operator.contains,
              value: 'bar',
              caseInsensitive: true,
            },
            {
              field: 'actor:User.jwtVersion',
              operator: Operator.equals,
              value: '1',
              coerceType: 'String',
            },
            {
              field: 'actor:Acting.model',
              operator: Operator.equals,
              path: 'actor:User.jwtVersion',
            },
          ],
        },
        ActorModel.User,
      ),
    ).toEqual({ field: 'email', operator: Operator.exists });
  });

  it('fails closed on unknown supplied maps, unmanaged actor endpoints, and non-supplied paths', () => {
    expect(() =>
      specializeActorCondition(
        { field: 'sec:Device.trusted', operator: Operator.equals, value: true },
        ActorModel.User,
      ),
    ).toThrow('Unhandled supplied path');

    expect(() =>
      specializeActorCondition(
        { field: 'actor:Clock.now', dateOperator: DateOperator.after, value: '2026-01-01' },
        ActorModel.User,
      ),
    ).toThrow('Unhandled supplied path');

    expect(() =>
      specializeActorCondition(
        { field: 'email', operator: Operator.equals, value: 'ada@example.com' },
        ActorModel.User,
      ),
    ).toThrow('Unexpected non-supplied leaf');

    expect(() =>
      specializeActorCondition(
        { field: 'actor:User.email', operator: Operator.equals, path: 'name' },
        ActorModel.User,
      ),
    ).toThrow('Unexpected non-supplied path');
  });
});

describe('actorRequirementParts', () => {
  it('extracts static grants and collapses grant-bearing branches from the grant-free condition', () => {
    const grant = { resource: 'db:Organization', id: 'org-1', action: 'manage' };
    const rule = { field: 'actor:User.email', operator: Operator.equals, value: 'ada@example.com' };
    const actingRule = {
      field: 'actor:Acting.model',
      operator: Operator.equals,
      value: ActorModel.User,
    };
    const requirement = {
      any: [
        { grant },
        {
          all: [{ rule: actingRule }, { rule }],
        },
      ],
    };

    expect(grantsOfActorRequirement(requirement)).toEqual([grant]);
    expect(grantFreeConditionOfActorRequirement(requirement)).toEqual({
      all: [actingRule, rule],
    });
    expect(grantFreeConditionOfActorRequirement({ all: [{ grant }, { rule }] })).toBe(false);
  });
});
