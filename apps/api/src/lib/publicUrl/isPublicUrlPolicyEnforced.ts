/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks, feature:integrations
 * @uses infrastructure:env
 */
import type { Env } from '#/config/env';

// why: local development calls localhost; test enforces so the policy is exercised as deployed.
const enforcedEnvironments: Record<Env['ENVIRONMENT'], boolean> = {
  local: false,
  test: true,
  pr: true,
  staging: true,
  prod: true,
};

export const isPublicUrlPolicyEnforced = (): boolean =>
  enforcedEnvironments[process.env.ENVIRONMENT as Env['ENVIRONMENT']] ?? true;
