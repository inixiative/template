/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import type { Action } from '@inixiative/transitions';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { updating } from '@template/permissions/transitions/utils';
import { notDeleted, statusIs } from '@template/shared/rules';

const { pending, active, failed } = FileVersionStatus;

export const fileVersionTransitions: Record<string, Action> = {
  confirm: {
    paths: [
      {
        from: {
          predicate: { all: [updating, notDeleted, statusIs(pending)] },
          permission: 'operate',
        },
        to: { predicate: { all: [notDeleted, statusIs(active)] } },
      },
    ],
  },
  fail: {
    paths: [
      {
        from: {
          predicate: { all: [updating, notDeleted, statusIs(pending)] },
          permission: 'operate',
        },
        to: { predicate: { all: [notDeleted, statusIs(failed)] } },
      },
    ],
  },
};
