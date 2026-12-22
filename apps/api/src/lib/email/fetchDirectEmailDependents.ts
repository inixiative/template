/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import type { ModelRow } from '@template/shared/utils/modelRow';

export type EmailDependentSummary = ModelRow<'EmailComponent' | 'EmailTemplate'> & {
  slug: string;
};

export type EmailDependentWithOwner =
  | ({ model: 'EmailComponent' } & Pick<
      EmailComponent,
      | 'id'
      | 'slug'
      | 'locale'
      | 'ownerModel'
      | 'organizationId'
      | 'spaceId'
      | 'userId'
      | 'inheritToSpaces'
      | 'componentSlugs'
    >)
  | ({ model: 'EmailTemplate' } & Pick<
      EmailTemplate,
      | 'id'
      | 'slug'
      | 'locale'
      | 'ownerModel'
      | 'organizationId'
      | 'spaceId'
      | 'userId'
      | 'inheritToSpaces'
      | 'componentSlugs'
    >);

const OWNER_DEPENDENT_SELECT = {
  id: true,
  slug: true,
  locale: true,
  ownerModel: true,
  organizationId: true,
  spaceId: true,
  userId: true,
  inheritToSpaces: true,
  componentSlugs: true,
} as const;

export const fetchDirectEmailDependentsOfSlug = async (
  slug: string,
): Promise<EmailDependentSummary[]> => {
  const where = { componentSlugs: { has: slug } };
  const select = { id: true, slug: true };
  const [components, templates] = await Promise.all([
    db.emailComponent.findMany({ where, select }),
    db.emailTemplate.findMany({ where, select }),
  ]);
  return [
    ...components.map((row) => ({ model: 'EmailComponent' as const, ...row })),
    ...templates.map((row) => ({ model: 'EmailTemplate' as const, ...row })),
  ];
};

export const fetchDirectEmailDependentsOfSlugs = async (
  slugs: readonly string[],
): Promise<EmailDependentWithOwner[]> => {
  if (!slugs.length) return [];
  const where = { componentSlugs: { hasSome: [...slugs] } };
  const [components, templates] = await Promise.all([
    db.emailComponent.findMany({ where, select: OWNER_DEPENDENT_SELECT }),
    db.emailTemplate.findMany({ where, select: OWNER_DEPENDENT_SELECT }),
  ]);
  return [
    ...components.map((row) => ({ model: 'EmailComponent' as const, ...row })),
    ...templates.map((row) => ({ model: 'EmailTemplate' as const, ...row })),
  ];
};
