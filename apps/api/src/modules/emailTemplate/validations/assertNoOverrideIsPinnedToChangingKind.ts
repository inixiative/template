/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:errors
 */

import type { CommunicationKind } from '@template/db';
import { db } from '@template/db';
import { fetchEmailRowsAtOwner } from '@template/email/render/fetchEmailRowsAtOwner';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import { type EmailOwnerRef, ownerScopeOfRow } from '@template/email/render/owner';
import { makeError } from '#/lib/errors';

export const assertNoOverrideIsPinnedToChangingKind = async (
  owner: EmailOwnerRef,
  input: { slug: string; locale: string; kind?: CommunicationKind },
): Promise<void> => {
  if (!input.kind) return;
  const { template: current } = await fetchEmailRowsAtOwner(input.slug, [], {
    ...owner,
    locale: input.locale,
  });
  if (!current || current.kind === input.kind) return;
  const sameSlugRows = await db.emailTemplate.findMany({
    where: { slug: input.slug, locale: input.locale, id: { not: current.id } },
  });
  for (const row of sameSlugRows) {
    const overridden = await fetchTemplateInheritedThroughOwnerCascade(
      input.slug,
      ownerScopeOfRow(row),
    );
    if (overridden?.id !== current.id) continue;
    throw makeError({
      status: 422,
      message: `Other emails override this ${current.kind} email and keep its kind, so its kind can't change.`,
    });
  }
};
