import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { TagOwnerModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createOrganization,
  createTag,
  createTagCategory,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const tagName = (prefix: string) => `${prefix}-${nextFactorySequenceNumber()}`;

describe('tagOwnerCategory hook', () => {
  it('allows a platform tag in a platform category', async () => {
    const cat = await createTagCategory({ ownerModel: TagOwnerModel.platform });
    const tag = await createTag(
      { name: tagName('platform-ok'), ownerModel: TagOwnerModel.platform, resources: [] },
      { tagCategory: cat.entity },
    );
    expect(tag.entity.ownerModel).toBe(TagOwnerModel.platform);
    expect(tag.entity.tagCategoryId).toBe(cat.entity.id);
  });

  it('rejects a User tag in a platform category (ownerModel mismatch)', async () => {
    const { entity: user } = await createUser();
    const cat = await createTagCategory({ ownerModel: TagOwnerModel.platform });
    const create = async () =>
      createTag(
        { name: tagName('mismatch-owner'), ownerModel: TagOwnerModel.User, resources: [] },
        { user, tagCategory: cat.entity },
      );
    await expect(create()).rejects.toThrow(/ownerModel/);
  });

  it('rejects a User tag whose userId differs from the User category', async () => {
    const { entity: a } = await createUser();
    const { entity: b } = await createUser();
    const cat = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user: a });
    const create = async () =>
      createTag(
        { name: tagName('mismatch-fk'), ownerModel: TagOwnerModel.User, resources: [] },
        { user: b, tagCategory: cat.entity },
      );
    await expect(create()).rejects.toThrow(/userId/);
  });

  it('refuses moving a tag to another category (422)', async () => {
    const { entity: user } = await createUser();
    const cat = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user });
    const target = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user });
    const tag = await createTag(
      { name: tagName('move'), ownerModel: TagOwnerModel.User, resources: [] },
      { user, tagCategory: cat.entity },
    );
    const move = async () =>
      db.tag.update({ where: { id: tag.entity.id }, data: { tagCategoryId: target.entity.id } });
    await expect(move()).rejects.toMatchObject({ status: 422 });
    await expect(move()).rejects.toThrow(/Tag\.tagCategoryId cannot change after create/);
  });

  it('refuses an upsert whose update arm moves the tag to another category (422)', async () => {
    const { entity: user } = await createUser();
    const cat = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user });
    const target = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user });
    const tag = await createTag(
      { name: tagName('upsert-move'), ownerModel: TagOwnerModel.User, resources: [] },
      { user, tagCategory: cat.entity },
    );
    const move = async () =>
      db.tag.upsert({
        where: { id: tag.entity.id },
        create: {
          name: tag.entity.name,
          ownerModel: TagOwnerModel.User,
          userId: user.id,
          tagCategoryId: cat.entity.id,
        },
        update: { tagCategoryId: target.entity.id },
      });
    await expect(move()).rejects.toMatchObject({ status: 422 });
  });

  it('allows an Organization tag in a matching Organization category', async () => {
    const { entity: org } = await createOrganization();
    const cat = await createTagCategory(
      { ownerModel: TagOwnerModel.Organization },
      { organization: org },
    );
    const tag = await createTag(
      { name: tagName('org-ok'), ownerModel: TagOwnerModel.Organization, resources: [] },
      { organization: org, tagCategory: cat.entity },
    );
    expect(tag.entity.organizationId).toBe(org.id);
  });

  it('refuses moving several tags at once to another category (422)', async () => {
    const { entity: user } = await createUser();
    const { entity: tagCategory } = await createTagCategory(
      { ownerModel: TagOwnerModel.User },
      { user },
    );
    const target = await createTagCategory({ ownerModel: TagOwnerModel.User }, { user });
    for (const name of [tagName('bulk'), tagName('bulk')])
      await createTag(
        { name, ownerModel: TagOwnerModel.User, resources: [] },
        { user, tagCategory },
      );
    const move = async () =>
      db.tag.updateManyAndReturn({
        where: { userId: user.id },
        data: { tagCategoryId: target.entity.id },
      });
    await expect(move()).rejects.toThrow(/Tag\.tagCategoryId cannot change after create/);
    expect(await db.tag.count({ where: { tagCategoryId: tagCategory.id } })).toBe(2);
  });

  it('cascades a user soft delete to its tags and tag categories', async () => {
    const { entity: user } = await createUser();
    const { entity: tagCategory } = await createTagCategory(
      { ownerModel: TagOwnerModel.User },
      { user },
    );
    const { entity: tag } = await createTag(
      { name: tagName('cascade'), ownerModel: TagOwnerModel.User, resources: [] },
      { user, tagCategory },
    );
    await db.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });

    expect(await db.tag.findUnique({ where: { id: tag.id } })).toBeNull();
    expect(await db.tagCategory.findUnique({ where: { id: tagCategory.id } })).toBeNull();
  });
});
