import { describe, expect, it } from 'bun:test';
import { createUser } from '@template/db/test';
import {
  createPhoneContact,
  fetchNotDeletedContactPositions,
  positions,
  restoreContact,
  softDeleteContact,
} from '#/hooks/orderedList/tests/setup';

describe('density invariant', () => {
  it('mixed create/delete/insert/restore stays [1..N]', async () => {
    const { entity: u } = await createUser();
    const items = [];
    for (let i = 0; i < 5; i++) items.push(await createPhoneContact(u.id)); // [1..5]

    await softDeleteContact(items[2]!.id); // not-deleted: [1,2,3,4]
    await createPhoneContact(u.id, 2); // not-deleted: [1,2,3,4,5]
    await restoreContact(items[2]!.id); // not-deleted: [1,2,3,4,5,6]

    expect(positions(await fetchNotDeletedContactPositions(u.id))).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
