/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:auth
 * @uses primitive:routeTemplates
 */
import { UserAction } from '@template/permissions/client';
import { actionRoute } from '#/lib/routeTemplates';
import { requireRecentTwoFactorMiddleware } from '#/middleware/auth/requireRecentTwoFactorMiddleware';
import { twoFactorRateLimit } from '#/middleware/rateLimit/twoFactorRateLimit';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meDisableTotpRoute = actionRoute({
  model: Modules.me,
  action: 'twoFactor/totp/disable',
  skipId: true,
  forbid: { tokens: true, spoof: true, batch: true },
  permission: UserAction.manageTwoFactor,
  rateLimits: [twoFactorRateLimit],
  middleware: [requireRecentTwoFactorMiddleware()],
  description: 'Disables authenticator app (TOTP) two-factor authentication.',
  tags: [OpenApiTags.me, OpenApiTags.twoFactor],
});
