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
import {
  fieldIs,
  fieldIsEmpty,
  fieldIsNot,
  fieldIsNotEmpty,
  fieldIsOneOf,
} from '@template/shared/rules';

const isNotUnique = fieldIsNot('isUnique', true);

const targetMatchesOwner = (target: string, owner: string): Condition => ({
  any: [
    fieldIsEmpty('targetModel'),
    { all: [fieldIsEmpty(target), fieldIsEmpty(owner)] },
    { field: target, operator: Operator.equals, path: owner },
  ],
  error: `${target} must match ${owner}`,
});

export const resourceBindingRules: Condition = {
  all: [
    {
      any: [
        { all: [fieldIsEmpty('targetModel'), fieldIsEmpty('bindingType'), isNotUnique] },
        ...resourceBindingTypeEntries.map(
          ({ targetModel, bindingType, type }): Condition => ({
            all: [
              fieldIs('targetModel', targetModel),
              fieldIs('bindingType', bindingType),
              type.isUnique ? fieldIs('isUnique', true) : isNotUnique,
              ...(type.allowUrl ? [] : [fieldIs('sourceModel', 'Artifact')]),
            ],
          }),
        ),
      ],
      error: 'targetModel does not support this bindingType, source or isUnique',
    },
    {
      any: [
        { all: [fieldIs('sourceModel', 'url'), fieldIsNotEmpty('url')] },
        { all: [fieldIs('sourceModel', 'Artifact'), fieldIsEmpty('url')] },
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
    fieldIsOneOf('kind', artifact.kinds),
    ...(artifact.readAccess ? [fieldIs('effectiveReadAccess', artifact.readAccess)] : []),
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
