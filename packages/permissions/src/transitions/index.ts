/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz
 * @uses none
 */
import type { TransitionMap } from '@inixiative/transitions';
import { fileVersionTransitions } from '@template/permissions/transitions/fileVersionTransitions';
import { integrationResourceTransitions } from '@template/permissions/transitions/integrationResourceTransitions';
import { memberRoleTransitions } from '@template/permissions/transitions/memberRoleTransitions';

export const transitions: TransitionMap = {
  'db:FileVersion': fileVersionTransitions,
  'db:IntegrationResource': integrationResourceTransitions,
  'db:OrganizationUser': memberRoleTransitions('organization'),
  'db:SpaceUser': memberRoleTransitions('space'),
};
