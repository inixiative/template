/**
 * @atlas
 * @kind registry
 * @partOf feature:files
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import { partyIs, partyIsEmpty } from '@template/db/registries/partyConditions';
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

const fieldsMatch = (field: string, path: string): Condition => ({
  any: [
    { all: [fieldIsEmpty(field), fieldIsEmpty(path)] },
    { field, operator: Operator.equals, path },
  ],
});

const targetIsOwner: Condition = {
  all: [
    fieldsMatch('targetModel', 'ownerModel'),
    fieldsMatch('targetUserId', 'userId'),
    fieldsMatch('targetOrganizationId', 'organizationId'),
    fieldsMatch('targetSpaceId', 'spaceId'),
  ],
};

const targetIsSpaceOfOwnerOrganization: Condition = {
  all: [
    partyIs('owner', 'Organization'),
    partyIs('target', 'Space'),
    fieldsMatch('targetOrganizationId', 'organizationId'),
  ],
};

export const resourceBindingRules: Condition = {
  all: [
    {
      any: [
        { all: [partyIsEmpty('target'), fieldIsEmpty('bindingType'), isNotUnique] },
        ...resourceBindingTypeEntries.map(
          ({ targetModel, bindingType, type }): Condition => ({
            all: [
              partyIs('target', targetModel),
              fieldIs('bindingType', bindingType),
              type.isUnique ? fieldIs('isUnique', true) : isNotUnique,
              ...(type.allowUrl ? [] : [partyIs('source', 'Artifact')]),
            ],
          }),
        ),
      ],
      error: 'targetModel does not support this bindingType, source or isUnique',
    },
    {
      any: [
        { all: [partyIs('source', 'url'), fieldIsNotEmpty('url')] },
        { all: [partyIs('source', 'Artifact'), fieldIsEmpty('url')] },
      ],
      error: 'url is set exactly when sourceModel is url',
    },
    {
      any: [partyIsEmpty('target'), targetIsOwner, targetIsSpaceOfOwnerOrganization],
      error: 'target must be the owner, or a space of the owner organization',
    },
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
