/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz, feature:integrations
 * @uses none
 */
import type { Action, Transition } from '@inixiative/transitions';
import { IntegrationResourceStatus } from '@template/db/generated/client/enums';
import {
  actingAsAPerson,
  actingAsTheRecordsIntegration,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule } from '@template/permissions/rebac/types';
import { creating, updating } from '@template/permissions/transitions/utils';
import { notDeleted, statusIs } from '@template/shared/rules';

const { tracked, missing, untracked } = IntegrationResourceStatus;

const byAPerson: ActionRule = { all: ['manage', actingAsAPerson] };
const byItsIntegration: ActionRule = { all: ['manage', actingAsTheRecordsIntegration] };

const statusPaths: Transition[] = [
  {
    from: { predicate: { all: [updating, statusIs(tracked)] }, permission: 'manage' },
    to: { predicate: { all: [notDeleted, statusIs(tracked)] } },
  },
  {
    from: { predicate: { all: [updating, statusIs(missing)] }, permission: 'manage' },
    to: { predicate: { all: [notDeleted, statusIs(missing)] } },
  },
  {
    from: {
      predicate: { all: [updating, notDeleted, statusIs(untracked)] },
      permission: 'manage',
    },
    to: { predicate: { all: [notDeleted, statusIs(untracked)] } },
  },
  {
    from: { predicate: { all: [updating, statusIs(tracked)] }, permission: byAPerson },
    to: { predicate: { all: [notDeleted, statusIs(untracked)] } },
  },
  {
    from: { predicate: { all: [updating, statusIs(untracked)] }, permission: byAPerson },
    to: { predicate: { all: [notDeleted, statusIs(tracked)] } },
  },
  {
    from: { predicate: { all: [updating, statusIs(missing)] }, permission: byAPerson },
    to: { predicate: { all: [notDeleted, statusIs(untracked)] } },
  },
  {
    from: {
      predicate: { all: [updating, statusIs(tracked)] },
      permission: byItsIntegration,
    },
    to: { predicate: { all: [notDeleted, statusIs(missing)] } },
  },
  {
    from: {
      predicate: { all: [updating, statusIs(missing)] },
      permission: byItsIntegration,
    },
    to: { predicate: { all: [notDeleted, statusIs(tracked)] } },
  },
];

export const integrationResourceTransitions: Record<string, Action> = {
  changeStatus: { paths: statusPaths },
  register: {
    paths: [
      {
        from: { predicate: creating, permission: 'create' },
        to: { predicate: statusIs(tracked) },
      },
      ...statusPaths,
    ],
  },
};
