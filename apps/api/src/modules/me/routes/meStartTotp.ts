/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:auth
 * @uses primitive:routeTemplates
 */
import { UserAction } from '@template/permissions/client';
import { actionRoute } from '#/lib/routeTemplates';
import { requireRecentTwoFactorMiddleware } from '#/middleware/auth/requireRecentTwoFactorMiddleware';
import { credentialChangeRateLimit } from '#/middleware/rateLimit/credentialChangeRateLimit';
import { twoFactorRateLimit } from '#/middleware/rateLimit/twoFactorRateLimit';
import {
  enrollmentStartBodySchema,
  totpStartResponseSchema,
} from '#/modules/me/schemas/twoFactorSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meStartTotpRoute = actionRoute({
  model: Modules.me,
  action: 'twoFactor/totp/start',
  skipId: true,
  forbid: { tokens: true, spoof: true, batch: true },
  bodySchema: enrollmentStartBodySchema,
  responseSchema: totpStartResponseSchema,
  permission: UserAction.manageTwoFactor,
  rateLimits: [credentialChangeRateLimit, twoFactorRateLimit],
  middleware: [requireRecentTwoFactorMiddleware()],
  description: 'Starts authenticator app (TOTP) setup and returns a secret and otpauth URI.',
  tags: [OpenApiTags.me, OpenApiTags.twoFactor],
});
