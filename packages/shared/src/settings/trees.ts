/**
 * @atlas
 * @kind registry
 * @partOf primitive:shared
 * @uses none
 */
import {
  allowOrganizationUserBilling,
  allowSpaceBilling,
  allowSpaceUserBilling,
  shareBillingAccountsWithMembers,
} from '@template/shared/settings/pieces/billing';
import { defaultTimezone, displayLocale } from '@template/shared/settings/pieces/localization';
import type { SettingTrees } from '@template/shared/settings/types';

export const SETTING_TREES = {
  User: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
  },
  Organization: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
    billing: {
      __label: 'Billing',
      allowSpaceBilling,
      allowOrganizationUserBilling,
      shareBillingAccountsWithMembers,
    },
  },
  Space: {
    __read: 'read',
    __manage: 'manage',
    general: { __label: 'General', defaultTimezone, displayLocale },
    billing: { __label: 'Billing', allowSpaceUserBilling, shareBillingAccountsWithMembers },
  },
  OrganizationUser: {
    __read: 'operate',
    __manage: 'operate',
    general: { __label: 'General', displayLocale },
    billing: { __label: 'Billing', allowSpaceUserBilling },
  },
  SpaceUser: {
    __read: 'operate',
    __manage: 'operate',
    general: { __label: 'General', displayLocale },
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
