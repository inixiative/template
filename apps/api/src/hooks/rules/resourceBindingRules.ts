/**
 * @atlas
 * @kind registry
 * @partOf feature:files
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import {
  type ResourceBindingType,
  resourceBindingTypeEntries,
} from '@template/shared/resourceBinding';

const isEmpty = (field: string): Condition => ({ field, operator: Operator.isEmpty, value: true });

const equals = (field: string, value: string | boolean): Condition => ({
  field,
  operator: Operator.equals,
  value,
});

const isNotUnique: Condition = { field: 'isUnique', operator: Operator.notEquals, value: true };

const targetMatchesOwner = (target: string, owner: string): Condition => ({
  any: [
    isEmpty('targetModel'),
    { all: [isEmpty(target), isEmpty(owner)] },
    { field: target, operator: Operator.equals, path: owner },
  ],
  error: `${target} must match ${owner}`,
});

export const resourceBindingRules: Condition = {
  all: [
    {
      any: [
        { all: [isEmpty('targetModel'), isEmpty('bindingType'), isNotUnique] },
        ...resourceBindingTypeEntries.map(
          ({ targetModel, bindingType, type }): Condition => ({
            all: [
              equals('targetModel', targetModel),
              equals('bindingType', bindingType),
              type.isUnique ? equals('isUnique', true) : isNotUnique,
              ...(type.allowUrl ? [] : [equals('sourceModel', 'Artifact')]),
            ],
          }),
        ),
      ],
      error: 'targetModel does not support this bindingType, source or isUnique',
    },
    {
      any: [
        {
          all: [
            equals('sourceModel', 'url'),
            { field: 'url', operator: Operator.notEmpty, value: true },
          ],
        },
        { all: [equals('sourceModel', 'Artifact'), isEmpty('url')] },
      ],
      error: 'url is set exactly when sourceModel is url',
    },
    targetMatchesOwner('targetModel', 'ownerModel'),
    targetMatchesOwner('targetUserId', 'userId'),
    targetMatchesOwner('targetOrganizationId', 'organizationId'),
    targetMatchesOwner('targetSpaceId', 'spaceId'),
  ],
};

/** Checked against the artifact with its latest `contentType`: a row rule sees only the binding. */
export const boundArtifactRules = ({ artifact }: ResourceBindingType): Condition => ({
  all: [
    { field: 'kind', operator: Operator.in, value: [...artifact.kinds] },
    ...(artifact.readAccess ? [equals('effectiveReadAccess', artifact.readAccess)] : []),
    ...(artifact.contentTypePrefix
      ? [
          {
            field: 'contentType',
            operator: Operator.startsWith,
            value: artifact.contentTypePrefix,
          },
        ]
      : []),
  ],
  error: 'This artifact does not have the kind, read access or contentType this bindingType needs',
});
