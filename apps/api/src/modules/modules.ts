/**
 * @atlas
 * @kind constant
 * @uses none
 */
import { type AccessorName, AccessorNames, isAccessorName } from '@template/db';

export const Modules = {
  ...AccessorNames,
  me: 'me',
  identify: 'identify',
  job: 'job',
  cache: 'cache',
  provider: 'provider',
  customer: 'customer',
  batch: 'batch',
  segmentMembership: 'segmentMembership',
} as const;

export type Module = (typeof Modules)[keyof typeof Modules];

export const MODULE_RESOURCE_ALIASES = {
  [Modules.me]: Modules.user,
} as const satisfies Partial<Record<Module, AccessorName>>;

export const resourceAccessorOfModule = (model: Module): AccessorName | null => {
  const target = MODULE_RESOURCE_ALIASES[model as keyof typeof MODULE_RESOURCE_ALIASES] ?? model;
  return isAccessorName(target) ? target : null;
};
