import { db, HookTiming, registerDbHook } from '@template/db';
import { ContactOwnerModel, ContactSource, ContactType } from '@template/db/generated/client/enums';
import { castArray } from '@template/shared/utils/castArray';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';

export const registerUserEmailContactHook = () => {
  registerDbHook(
    'userEmailContact:create',
    'User',
    HookTiming.after,
    CREATE_ACTIONS,
    async ({ result }) => {
      const users = castArray(result ?? []);
      if (!users.length) return;
      await db.contact.createManyAndReturn({
        data: users.map((user) => ({
          ownerModel: ContactOwnerModel.User,
          userId: user.id,
          type: ContactType.email,
          value: { address: user.email },
          source: ContactSource.userCreation,
        })),
      });
    },
  );
};
