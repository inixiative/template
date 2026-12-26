/**
 * @atlas
 * @kind client
 * @partOf feature:auth
 * @uses infrastructure:prisma, infrastructure:redis, primitive:appEvents
 */
import { db, dbAcceptingCreateManyAndUpdateMany, redisClient, redisNamespace } from '@template/db';
import { AUTH_PATHS } from '@template/shared/auth/authPaths';
import { passwordLength } from '@template/shared/auth/passwordLength';
import { appUrls } from '@template/shared/utils/appUrls';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { emitAppEvent } from '#/appEvents/emit';
import { authPlugins } from '#/lib/auth/authPlugins';
import { deletePasswordOfUnverifiedUser } from '#/lib/auth/deletePasswordOfUnverifiedUser';
import { fetchUserHasAccount } from '#/lib/auth/queries/fetchUserHasAccount';
import { incrementSecondaryStorageKey } from '#/lib/auth/queries/incrementSecondaryStorageKey';
import { clientIpHeader } from '#/lib/clientAddress';
import { allowedCorsOrigins } from '#/middleware/corsMiddleware';
import { rotateUserJwts } from '#/modules/user/services/rotateUserJwts';

const trustedClientIpHeader = clientIpHeader();

export const auth = betterAuth({
  database: prismaAdapter(dbAcceptingCreateManyAndUpdateMany, {
    provider: 'postgresql',
  }),

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: appUrls.baseUrls.api,

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: passwordLength.min,
    maxPasswordLength: passwordLength.max,
    resetPasswordTokenExpiresIn: 60 * 60,
    // why: after the first sign-up, only the inbox owner may choose the password until the email is verified.
    onExistingUserSignUp: async ({ user }) => {
      await deletePasswordOfUnverifiedUser(user.id);
      if (await fetchUserHasAccount(user.id)) return;
      await auth.api.requestPasswordReset({
        body: { email: user.email, redirectTo: appUrls.primaryFrontend(AUTH_PATHS.resetPassword) },
      });
    },
    sendResetPassword: async ({ user, url }) => {
      await emitAppEvent('user.passwordResetRequested', {
        userId: user.id,
        emailVerified: user.emailVerified,
        passwordResetUrl: url,
      });
    },
    onPasswordReset: async ({ user }) => {
      await rotateUserJwts(user.id);
      if (user.emailVerified) return;
      await db.txn(async () => {
        await db.user.update({ where: { id: user.id }, data: { emailVerified: true } });
        await emitAppEvent('user.emailVerified', { userId: user.id });
      });
    },
  },

  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await emitAppEvent('user.verificationRequested', { userId: user.id, verificationUrl: url });
    },
    afterEmailVerification: async (user) => {
      await emitAppEvent('user.emailVerified', { userId: user.id });
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          if (user.emailVerified) await emitAppEvent('user.emailVerified', { userId: user.id });
        },
      },
    },
  },

  socialProviders: {
    google:
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ? {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }
        : undefined,
  },

  // Sessions exist only for the sign-in handshake; jwtHandoffPlugin swaps each one for a JWT.
  session: {
    expiresIn: 10 * 60,
  },

  user: {
    additionalFields: {
      platformRole: {
        type: ['user', 'superadmin'],
        required: false,
        defaultValue: 'user',
        input: false,
      },
      lastLoginAt: {
        type: 'date',
        required: false,
        input: false,
      },
      jwtVersion: {
        type: 'number',
        required: false,
        defaultValue: 0,
        input: false,
        returned: false,
      },
      twoFactorEnabled: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },

  advanced: {
    ipAddress: trustedClientIpHeader ? { ipAddressHeaders: [trustedClientIpHeader] } : undefined,
    database: {
      generateId: () => Bun.randomUUIDv7(),
      // why: Prisma field encryption replaces jwks.privateKey with encryptedPrivateKey* columns
      validateSchema: false,
    },
  },

  plugins: authPlugins(),

  // Every endpoint that acts on a live session: none survives sign-in, and a session never mints a JWT.
  disabledPaths: [
    '/token',
    '/get-session',
    '/update-session',
    '/list-sessions',
    '/revoke-session',
    '/revoke-sessions',
    '/revoke-other-sessions',
    '/sign-out',
    '/update-user',
    '/change-email',
    '/change-password',
    '/verify-password',
    '/delete-user',
    '/delete-user/callback',
    '/link-social',
    '/unlink-account',
    '/list-accounts',
    '/account-info',
    '/get-access-token',
    '/refresh-token',
    '/one-time-token/generate',
    // why: only the first sign-up sends a verification link; asking again sends a password reset link.
    '/send-verification-email',
  ],

  trustedOrigins: allowedCorsOrigins(),

  // Failures before the flow's own errorCallbackURL is known (e.g. state_mismatch) land on login, not the API.
  onAPIError:
    appUrls.frontendOrigins().length > 0
      ? { errorURL: appUrls.primaryFrontend(AUTH_PATHS.login) }
      : undefined,

  secondaryStorage: {
    get: async (key) => {
      const value = await redisClient().get(`${redisNamespace.session}:${key}`);
      return value ? JSON.parse(value) : null;
    },
    set: async (key, value, ttl) => {
      await redisClient().setex(
        `${redisNamespace.session}:${key}`,
        ttl ?? 86400,
        JSON.stringify(value),
      );
    },
    delete: async (key) => {
      await redisClient().del(`${redisNamespace.session}:${key}`);
    },
    getAndDelete: async (key) => {
      const value = await redisClient().getdel(`${redisNamespace.session}:${key}`);
      return value ? JSON.parse(value) : null;
    },
    increment: (key, ttl) => incrementSecondaryStorageKey(key, ttl),
  },
});

export type Auth = typeof auth;
