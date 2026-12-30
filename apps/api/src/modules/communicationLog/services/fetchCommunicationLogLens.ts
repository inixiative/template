/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:authz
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
import type { Permix } from '@template/permissions/client';
import { admittedRecords } from '@template/permissions/rebac';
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

const ownerCascadeCondition = (
  model: EmailOwnedModel,
  owner: EmailOwnerRef,
  permix: Permix,
): Condition => {
  const accessor = model === 'EmailTemplate' ? 'emailTemplate' : 'emailComponent';
  return {
    all: [
      notDeleted,
      {
        any: ownerCascade(owner.ownerModel).map((tier) => ownerTierCondition(model, owner, tier)),
      },
      admittedRecords(permix, accessor, 'read'),
    ],
  };
};

const communicationLogReadLensFor = (
  owner: EmailOwnerRef | null,
  permix?: Permix,
): LensNarrowing => {
  const templateWhere: Condition =
    owner && permix ? ownerCascadeCondition('EmailTemplate', owner, permix) : notDeleted;
  const componentWhere: Condition =
    owner && permix ? ownerCascadeCondition('EmailComponent', owner, permix) : notDeleted;

  return omitSensitiveFieldsAndForeignKeys({
    parent: lensFor('CommunicationLog'),
    mapDefaults: {
      prisma: {
        models: {
          EmailTemplate: {
            where: templateWhere,
            sources: { id: { label: 'name' } },
          },
          EmailComponent: {
            where: componentWhere,
            sources: { id: { label: 'slug' } },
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
  permix?: Permix,
): Promise<CommunicationLogLensSurface> => {
  const lens = communicationLogReadLensFor(owner, permix);
  return {
    source: builderSource(lens),
    sourceValues: await fetchSourceValues(lens),
    decoration: communicationLogRuleDecoration,
  };
};
