/**
 * @atlas
 * @kind registry
 * @partOf primitive:shared
 * @uses none
 */
import { preserveOnRevoke } from '@template/shared/settings/pieces/artifacts';
import { defaultTimezone, displayLocale } from '@template/shared/settings/pieces/localization';
import type { SettingTrees } from '@template/shared/settings/types';

const artifactsBranch = { __label: 'Artifacts', preserveOnRevoke } as const;

export const SETTING_TREES = {
  User: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
    artifacts: artifactsBranch,
  },
  Organization: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
    artifacts: artifactsBranch,
  },
  Space: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
    artifacts: artifactsBranch,
  },
  OrganizationUser: {
    __read: 'operate',
    __manage: 'operate',
    general: { __label: 'General', displayLocale },
    artifacts: artifactsBranch,
  },
  SpaceUser: {
    __read: 'operate',
    __manage: 'operate',
    general: { __label: 'General', displayLocale },
    artifacts: artifactsBranch,
  },
  Project: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone },
  },
  Integration: { __read: 'read', __manage: 'manage' },
  ProjectIntegration: { __read: 'read', __manage: 'manage' },
  IntegrationFamily: { __read: 'read', __manage: 'manage' },
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific branches and `field:value` kinds below
  // ==========================================================================
} as const satisfies SettingTrees;
