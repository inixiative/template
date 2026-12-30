/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { lensFor, omitSensitiveFieldsAndForeignKeys } from '@template/db/lens';
import { ownerCascadeBindCondition } from '@template/email/render/owner';
import { notDeleted } from '@template/shared/rules';

const baseCommunicationLogLens: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  mapDefaults: {
    prisma: {
      models: {
        EmailTemplate: {
          where: notDeleted,
          sources: { slug: { label: 'name', where: notDeleted } },
        },
        EmailComponent: { where: notDeleted, sources: { slug: { where: notDeleted } } },
      },
    },
  },
  root: {
    omits: ['renderIssues'],
    relations: {
      emailTemplate: {
        omits: ['id', 'mjml', 'lens', 'componentSlugs', 'missingComponentSlugs'],
        sources: { slug: { from: 'mapDefaults' } },
      },
      componentVersions: {
        omits: ['id', 'createdAt'],
        relations: {
          emailComponent: {
            omits: ['id', 'mjml', 'componentSlugs', 'missingComponentSlugs', 'expectations'],
            sources: { slug: { from: 'mapDefaults' } },
          },
        },
      },
    },
  },
};

export const communicationLogListFilterLens: LensNarrowing =
  omitSensitiveFieldsAndForeignKeys(baseCommunicationLogLens);

export const ownerCommunicationLogListFilterLens: LensNarrowing = omitSensitiveFieldsAndForeignKeys(
  {
    parent: baseCommunicationLogLens,
    mapDefaults: {
      prisma: {
        models: {
          EmailTemplate: {
            where: ownerCascadeBindCondition,
            sources: { slug: { label: 'name', where: ownerCascadeBindCondition } },
          },
          EmailComponent: {
            where: ownerCascadeBindCondition,
            sources: { slug: { where: ownerCascadeBindCondition } },
          },
        },
      },
    },
  },
);
