/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import type { Action } from '@inixiative/transitions';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { fieldIs, updating } from '@template/permissions/transitions/utils';
import { notDeleted } from '@template/shared/rules';

const { pending, active, failed } = FileVersionStatus;

export const fileVersionTransitions: Record<string, Action> = {
  confirm: {
    paths: [
      {
        from: {
          predicate: { all: [updating, notDeleted, fieldIs('status', pending)] },
          permission: 'operate',
        },
        to: { predicate: { all: [notDeleted, fieldIs('status', active)] } },
      },
    ],
  },
  fail: {
    paths: [
      {
        from: {
          predicate: { all: [updating, notDeleted, fieldIs('status', pending)] },
          permission: 'operate',
        },
        to: { predicate: { all: [notDeleted, fieldIs('status', failed)] } },
      },
    ],
  },
};
