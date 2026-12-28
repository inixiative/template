/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import type { Action } from '@inixiative/transitions';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { updating } from '@template/permissions/transitions/utils';
import { deleted, notDeleted, statusIs } from '@template/shared/rules';

const { pending, active, purging, purged, failed } = FileVersionStatus;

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
  // System-only sweeper transitions (`permission: null` denies every non-superadmin actor; no HTTP route exposes them; jobs check legality only).
  expire: {
    paths: [
      {
        from: {
          predicate: { all: [updating, statusIs(pending)] },
          permission: null,
        },
        to: { predicate: statusIs(failed) },
      },
    ],
  },
  purge: {
    paths: [
      {
        from: {
          predicate: { all: [updating, deleted, statusIs(active)] },
          permission: null,
        },
        to: { predicate: { all: [deleted, statusIs(purging)] } },
      },
    ],
  },
  finishPurge: {
    paths: [
      {
        from: {
          predicate: { all: [updating, statusIs(purging)] },
          permission: null,
        },
        to: { predicate: statusIs(purged) },
      },
    ],
  },
};
