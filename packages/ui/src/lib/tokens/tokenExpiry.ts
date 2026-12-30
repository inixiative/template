/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { DAY_MS, type ExpiryPreset } from '@template/ui/lib/expiry';

export const tokenExpiryPresets = [
  { value: 'never', label: 'Never', relativeMs: null },
  { value: '1', label: '1 day', relativeMs: DAY_MS },
  { value: '7', label: '7 days', relativeMs: 7 * DAY_MS },
  { value: '30', label: '30 days', relativeMs: 30 * DAY_MS },
  { value: '90', label: '90 days', relativeMs: 90 * DAY_MS },
] as const satisfies readonly ExpiryPreset[];

export type TokenExpiry = (typeof tokenExpiryPresets)[number]['value'];
