/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { DbAction, db, HookTiming, registerDbHook, unregisterDbHook } from '@template/db';
import { cleanupTouchedTables, createEmailComponent, createEmailTemplate } from '@template/db/test';
import { recomputeAndStoreMissingComponentSlugs } from '@template/email/render/recomputeAndStoreMissingComponentSlugs';

const cardBody = '{{#slot:inner:default}}{{#component:x}}{{/component:x}}{{/slot:inner:default}}';

describe('recomputeAndStoreMissingComponentSlugs', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  afterEach(async () => {
    unregisterDbHook('move-email-version');
    await cleanupTouchedTables(db);
  });

  it('ignores a missing default-slot child only when the template overrides that slot', async () => {
    await createEmailComponent({ slug: 'card', mjml: cardBody });
    const { entity: overridden } = await createEmailTemplate({
      mjml: '{{#component:card}}{{#slot:inner}}OVERRIDE{{/slot:inner}}{{/component:card}}',
    });
    const { entity: inherited } = await createEmailTemplate({
      mjml: '{{#component:card}}{{/component:card}}',
    });
    expect(await recomputeAndStoreMissingComponentSlugs('EmailTemplate', overridden.id)).toBe(
      false,
    );
    expect(await recomputeAndStoreMissingComponentSlugs('EmailTemplate', inherited.id)).toBe(true);
    expect(
      (await db.emailTemplate.findUniqueOrThrow({ where: { id: overridden.id } }))
        .missingComponentSlugs,
    ).toEqual([]);
    expect(
      (await db.emailTemplate.findUniqueOrThrow({ where: { id: inherited.id } }))
        .missingComponentSlugs,
    ).toEqual(['x']);
  });

  it('writes only on change and preserves the authored timestamp for both models', async () => {
    const { entity: template } = await createEmailTemplate({
      mjml: '{{#component:x}}{{/component:x}}',
    });
    const { entity: component } = await createEmailComponent({
      mjml: '{{#component:x}}{{/component:x}}',
    });
    for (const [model, row] of [
      ['EmailTemplate', template],
      ['EmailComponent', component],
    ] as const) {
      expect(await recomputeAndStoreMissingComponentSlugs(model, row.id)).toBe(true);
      expect(await recomputeAndStoreMissingComponentSlugs(model, row.id)).toBe(false);
      const stored =
        model === 'EmailTemplate'
          ? await db.emailTemplate.findUniqueOrThrow({ where: { id: row.id } })
          : await db.emailComponent.findUniqueOrThrow({ where: { id: row.id } });
      expect(stored.missingComponentSlugs).toEqual(['x']);
      expect(stored.updatedAt).toEqual(row.updatedAt);
    }
  });

  it('does not overwrite a row whose authored timestamp moves after the read', async () => {
    const { entity: template } = await createEmailTemplate({
      mjml: '{{#component:x}}{{/component:x}}',
    });
    const movedAt = new Date(template.updatedAt.getTime() + 1000);
    let moved = false;
    registerDbHook(
      'move-email-version',
      'EmailTemplate',
      HookTiming.before,
      [DbAction.updateManyAndReturn],
      async () => {
        moved = true;
        await db.emailTemplate.update({
          where: { id: template.id },
          data: { updatedAt: movedAt, mjml: 'Authored content' },
        });
      },
    );
    expect(await recomputeAndStoreMissingComponentSlugs('EmailTemplate', template.id)).toBe(false);
    expect(moved).toBe(true);
    const stored = await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } });
    expect(stored.updatedAt).toEqual(movedAt);
    expect(stored.mjml).toBe('Authored content');
    expect(stored.missingComponentSlugs).toEqual([]);
  });

  it('waits for a template lock when stored degradation is stale and recomputes both deletions', async () => {
    const { entity: a } = await createEmailComponent({ slug: 'a' });
    const { entity: b } = await createEmailComponent({ slug: 'b' });
    const { entity: template } = await createEmailTemplate({
      mjml: '{{#component:a}}{{/component:a}}{{#component:b}}{{/component:b}}',
    });
    await db.emailComponent.update({
      where: { id: a.id },
      data: { deletedAt: new Date() },
    });
    expect(
      (await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } }))
        .missingComponentSlugs,
    ).toEqual([]);
    const locked = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let settled = false;
    const holder = db.txn(async () => {
      await db.findForUpdate('EmailTemplate', { id: template.id });
      await db.emailComponent.update({
        where: { id: b.id },
        data: { deletedAt: new Date() },
      });
      locked.resolve();
      await release.promise;
    });
    void holder.catch((error) => locked.reject(error));
    let completion: Promise<PromiseSettledResult<unknown>[]> = Promise.allSettled([holder]);
    try {
      await locked.promise;
      const recompute = recomputeAndStoreMissingComponentSlugs('EmailTemplate', template.id)
        .then((result) => {
          settled = true;
          return result;
        })
        .catch((error) => {
          settled = true;
          throw error;
        });
      completion = Promise.allSettled([holder, recompute]);
      await Bun.sleep(300);
      expect(settled).toBe(false);
    } finally {
      release.resolve();
      const results = await completion;
      expect(results[0].status).toBe('fulfilled');
      expect(results[1]).toEqual({ status: 'fulfilled', value: true });
    }
    expect(
      (await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } }))
        .missingComponentSlugs,
    ).toEqual(['a', 'b']);
  });

  it('skips soft-deleted rows', async () => {
    const { entity: template } = await createEmailTemplate({
      deletedAt: new Date(),
      mjml: '{{#component:x}}{{/component:x}}',
    });
    expect(await recomputeAndStoreMissingComponentSlugs('EmailTemplate', template.id)).toBe(false);
  });
});
