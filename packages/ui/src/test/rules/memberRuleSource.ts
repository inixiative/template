/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { type RuleBuilderSource, withAllRelations } from '@inixiative/rules-builder';

export const MEMBER_RULE_SOURCE: RuleBuilderSource = withAllRelations({
  mapName: 'demo',
  model: 'Member',
  maps: {
    demo: {
      enums: { MemberTier: ['bronze', 'silver', 'gold'] },
      models: {
        Member: {
          fields: {
            email: { kind: 'scalar', type: 'String' },
            points: { kind: 'scalar', type: 'Int' },
            region: { kind: 'scalar', type: 'String' },
            accountId: { kind: 'scalar', type: 'BigInt' },
            tasks: {
              kind: 'object',
              type: 'Task',
              isList: true,
              relationName: 'MemberTasks',
              fromFields: [],
              toFields: [],
            },
            awards: {
              kind: 'object',
              type: 'EarnedAward',
              isList: true,
              relationName: 'MemberAwards',
              fromFields: [],
              toFields: [],
            },
          },
        },
        Task: {
          fields: {
            completed: { kind: 'scalar', type: 'Boolean' },
            name: { kind: 'scalar', type: 'String' },
            createdAt: { kind: 'scalar', type: 'DateTime' },
            points: { kind: 'scalar', type: 'Int' },
          },
        },
        EarnedAward: {
          fields: {
            earnedAt: { kind: 'scalar', type: 'DateTime' },
            awardId: { kind: 'scalar', type: 'String' },
            award: {
              kind: 'object',
              type: 'Award',
              relationName: 'EarnedAwardAward',
              fromFields: [],
              toFields: [],
            },
          },
        },
        Award: { fields: { title: { kind: 'scalar', type: 'String' } } },
      },
    },
  },
});
