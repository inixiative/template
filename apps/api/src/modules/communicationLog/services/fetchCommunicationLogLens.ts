/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { Condition, LensNarrowing, SourceValues } from '@inixiative/json-rules';
import { builderSource, type Decoration, type LensBuilderSource } from '@inixiative/rules-builder';
import { fetchSourceValues } from '@template/db';
import type { EmailOwnerModel } from '@template/db/generated/client/enums';
import { lensFor, omitSensitiveFieldsAndForeignKeys } from '@template/db/lens';
import { partyIs } from '@template/db/registries/partyConditions';
import {
  BIND_NAME_BY_OWNER_MODEL,
  ownerKindsTheArmIdentifies,
} from '@template/db/registries/polymorphicAxisPointsAt';
import {
  type EmailOwnedModel,
  type EmailOwnerRef,
  ownerCascade,
  tierRequiresInheritToSpaces,
} from '@template/email/render/owner';
import { fieldIs, notDeleted } from '@template/shared/rules';
import { communicationLogRuleDecoration } from '#/modules/communicationLog/lib/communicationLogRuleDecoration';

export type CommunicationLogLensSurface = {
  source: LensBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

const ownerTierCondition = (
  model: EmailOwnedModel,
  owner: EmailOwnerRef,
  tier: EmailOwnerModel,
): Condition => ({
  all: [
    partyIs('owner', tier),
    ...ownerKindsTheArmIdentifies(model, 'ownerModel', tier).map(({ kind, column }) =>
      fieldIs(column, owner[BIND_NAME_BY_OWNER_MODEL[kind]] ?? null),
    ),
    ...(tierRequiresInheritToSpaces(tier, owner.ownerModel)
      ? [fieldIs('inheritToSpaces', true)]
      : []),
  ],
});

const ownerCascadeCondition = (model: EmailOwnedModel, owner: EmailOwnerRef): Condition => ({
  all: [
    notDeleted,
    {
      any: ownerCascade(owner.ownerModel).map((tier) => ownerTierCondition(model, owner, tier)),
    },
  ],
});

const communicationLogReadLensFor = (owner: EmailOwnerRef | null): LensNarrowing => {
  const templateWhere: Condition = owner
    ? ownerCascadeCondition('EmailTemplate', owner)
    : notDeleted;
  const componentWhere: Condition = owner
    ? ownerCascadeCondition('EmailComponent', owner)
    : notDeleted;

  return omitSensitiveFieldsAndForeignKeys({
    parent: lensFor('CommunicationLog'),
    mapDefaults: {
      prisma: {
        models: {
          EmailTemplate: {
            where: templateWhere,
            sources: { id: { label: 'name', where: templateWhere } },
          },
          EmailComponent: {
            where: componentWhere,
            sources: { id: { label: 'slug', where: componentWhere } },
          },
        },
      },
    },
    root: {
      omits: ['renderIssues'],
      relations: {
        emailTemplate: { picks: ['id', 'name'], sources: { id: { from: 'mapDefaults' } } },
        componentVersions: {
          picks: ['slug'],
          relations: {
            emailComponent: { picks: ['id', 'slug'], sources: { id: { from: 'mapDefaults' } } },
          },
        },
      },
    },
  });
};

export const fetchCommunicationLogLens = async (
  owner: EmailOwnerRef | null,
): Promise<CommunicationLogLensSurface> => {
  const lens = communicationLogReadLensFor(owner);
  return {
    source: builderSource(lens),
    sourceValues: await fetchSourceValues(lens),
    decoration: communicationLogRuleDecoration,
  };
};
