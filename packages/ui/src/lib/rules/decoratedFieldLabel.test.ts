/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { decoratedFieldLabel } from '@template/ui/lib/rules/decoratedFieldLabel';
import { decoratedRelationLabel } from '@template/ui/lib/rules/decoratedRelationLabel';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

const scope = {
  groups: { containers: [], containerOf: new Map(), facetIds: new Set() },
  rootLabel: '',
  elementModel: 'Member',
  source: {
    mapName: 'demo',
    model: 'Member',
    maps: {
      demo: {
        models: {
          Member: {
            fields: {
              memberTasks: { kind: 'object', type: 'MemberTask', isList: true },
              points: { kind: 'scalar', type: 'Int' },
            },
          },
          MemberTask: { fields: { taskId: { kind: 'scalar', type: 'String' } } },
        },
      },
    },
  },
  decoration: {
    labels: {
      models: { MemberTask: { label: 'Tasks' } },
      fields: { 'MemberTask.taskId': { label: 'Task' } },
    },
  },
} as unknown as RuleBuilderScope;

describe('decoratedFieldLabel and decoratedRelationLabel', () => {
  test('names a foreign key by its decorated label', () => {
    expect(decoratedFieldLabel({ ...scope, elementModel: 'MemberTask' }, 'taskId')).toBe('Task');
  });

  test('names a relation by its model label', () => {
    expect(decoratedRelationLabel(scope, 'memberTasks')).toBe('Tasks');
  });

  test('returns undefined when nothing decorates the path', () => {
    expect(decoratedFieldLabel(scope, 'points')).toBeUndefined();
    expect(decoratedFieldLabel(scope, 'unknown.hop.path')).toBeUndefined();
    expect(decoratedRelationLabel(scope, 'notARelation')).toBeUndefined();
  });
});

describe('labels for a relation reached through another relation', () => {
  const nested = {
    source: {
      mapName: 'db',
      model: 'Member',
      maps: {
        db: {
          models: {
            Member: {
              fields: { memberTasks: { kind: 'object', type: 'MemberTask', isList: true } },
            },
            MemberTask: { fields: { task: { kind: 'object', type: 'Task' } } },
            Task: {
              fields: {
                tagAttachments: { kind: 'object', type: 'TaskTagAttachment', isList: true },
              },
            },
            TaskTagAttachment: { fields: { tag: { kind: 'object', type: 'Tag' } } },
            Tag: { fields: { id: { kind: 'scalar', type: 'String' } } },
          },
        },
      },
    },
    decoration: {
      labels: {
        models: { TaskTagAttachment: { label: 'Task tags' } },
        fields: { 'Tag.id': { label: 'Tag' } },
      },
    },
    elementModel: 'MemberTask',
  } as unknown as RuleBuilderScope;
  const rebased = (model: string) =>
    ({ ...nested, source: { ...nested.source, model } }) as unknown as RuleBuilderScope;

  test('names a relation addressed through a dotted path', () => {
    expect(decoratedRelationLabel(rebased('MemberTask'), 'task.tagAttachments')).toBe('Task tags');
  });

  test('names a relation addressed directly', () => {
    expect(decoratedRelationLabel(rebased('Task'), 'tagAttachments')).toBe('Task tags');
  });

  test('names a field under that relation', () => {
    expect(decoratedFieldLabel({ ...nested, elementModel: 'TaskTagAttachment' }, 'tag.id')).toBe(
      'Tag',
    );
  });
});
