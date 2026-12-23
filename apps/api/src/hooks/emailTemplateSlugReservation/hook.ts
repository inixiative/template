/**
 * @atlas
 * @kind handler
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:errors
 */
import { DbAction, db, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import type { EmailOwnerModel, EmailTemplate } from '@template/db/generated/client/client';
import { castArray } from '@template/shared/utils/castArray';
import { chunk, groupBy, isPlainObject } from 'es-toolkit';
import { HOOK_FETCH_CHUNK_SIZE, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

type TemplateWrite = Partial<Pick<EmailTemplate, 'id' | 'slug' | 'ownerModel' | 'deletedAt'>>;

const isRecord = (value: unknown): value is Record<string, unknown> => isPlainObject(value);

const merge = (previous: unknown, data: unknown): TemplateWrite => ({
  ...(isRecord(previous) ? previous : {}),
  ...(isRecord(data) ? data : {}),
});

const rowsAfterWrite = ({
  action,
  args,
  previous,
}: HookOptions<EmailTemplate>): TemplateWrite[] => {
  const { data, create, update } = (isRecord(args) ? args : {}) as Record<string, unknown>;
  switch (action) {
    case DbAction.create:
    case DbAction.createManyAndReturn:
      return castArray(data).filter(isRecord) as TemplateWrite[];
    case DbAction.update:
      return [merge(previous, data)];
    case DbAction.updateManyAndReturn:
      return castArray(previous ?? []).map((row) => merge(row, data));
    case DbAction.upsert:
      return [previous ? merge(previous, update) : merge(undefined, create)];
    default:
      return [];
  }
};

const tierOf = (row: TemplateWrite): EmailOwnerModel => row.ownerModel ?? 'default';

const reservedSlugError = (slug: string, claiming: EmailOwnerModel, heldBy: EmailOwnerModel) =>
  makeError({
    status: 409,
    message:
      claiming === 'admin'
        ? `Template slug "${slug}" is already used by a ${heldBy} template, so it cannot become an admin template.`
        : `Template slug "${slug}" is not available.`,
  });

const assertSlugsAvailable = async (bySlug: Record<string, TemplateWrite[]>): Promise<void> => {
  const slugs = Object.keys(bySlug).sort();
  if (!slugs.length) return;

  const isAdminBySlug = new Map<string, boolean>();
  for (const slug of slugs) {
    const tiers = new Set(bySlug[slug].map(tierOf));
    const isAdmin = tiers.has('admin');
    if (isAdmin && tiers.size > 1) {
      const other = [...tiers].find((tier) => tier !== 'admin') ?? 'default';
      throw reservedSlugError(slug, other, 'admin');
    }
    isAdminBySlug.set(slug, isAdmin);
  }

  for (const slugChunk of chunk(slugs, HOOK_FETCH_CHUNK_SIZE)) {
    // Fence every slug in the batch under its single-row Redis key and lock all existing rows
    // (live and soft-deleted) in one ordered SELECT ... FOR NO KEY UPDATE.
    const locked = await db.withDeleted(() =>
      db.findForUpdate<EmailTemplate>(
        'EmailTemplate',
        { slug: { in: slugChunk } },
        { upserting: true },
      ),
    );
    const lockedBySlug = groupBy(locked, (row) => row.slug);

    for (const slug of slugChunk) {
      const rows = bySlug[slug];
      const isAdmin = isAdminBySlug.get(slug) ?? false;
      const ownIds = new Set(
        rows.map((row) => row.id).filter((id): id is string => typeof id === 'string'),
      );
      // Soft-deleted admin rows keep their reservation, while soft-deleted user/tenant rows must
      // not squat admin slugs (including when revive() runs inside db.withDeleted).
      const holder = (lockedBySlug[slug] ?? []).find((row) => {
        if (ownIds.has(row.id)) return false;
        return isAdmin ? row.ownerModel !== 'admin' && !row.deletedAt : row.ownerModel === 'admin';
      });
      if (holder)
        throw reservedSlugError(slug, isAdmin ? 'admin' : tierOf(rows[0]), holder.ownerModel);
    }
  }
};

export const registerEmailTemplateSlugReservationHook = () => {
  registerDbHook<EmailTemplate>(
    'emailTemplateSlugReservation',
    'EmailTemplate',
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      const notDeleted = rowsAfterWrite(options).filter(
        (row): row is TemplateWrite & { slug: string } =>
          typeof row.slug === 'string' && !row.deletedAt,
      );
      await assertSlugsAvailable(groupBy(notDeleted, (row) => row.slug));
    },
  );
};
