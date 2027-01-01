# Authentication

<!-- toc:start -->

## Contents

- [Overview](#overview)
- [Sign-in (the BetterAuth handshake)](#sign-in-the-betterauth-handshake)
  - [Configuration](#configuration)
  - [What lives where](#what-lives-where)
  - [jwtHandoffPlugin](#jwthandoffplugin)
  - [Auth Routes](#auth-routes)
- [User JWT](#user-jwt)
  - [Verification](#verification)
  - [jwtAuthMiddleware](#jwtauthmiddleware)
  - [Revocation and sign-out](#revocation-and-sign-out)
  - [Spoofing and WebSockets](#spoofing-and-websockets)
- [Account changes through BetterAuth (withThrowawaySession)](#account-changes-through-betterauth-withthrowawaysession)
  - [Change password](#change-password)
  - [The same pattern for the next account changes](#the-same-pattern-for-the-next-account-changes)
- [Two-Factor Authentication (Passkey + TOTP)](#two-factor-authentication-passkey--totp)
  - [Auth Middleware & 2FA Flow](#auth-middleware--2fa-flow)
- [OAuth + One-Time Token](#oauth--one-time-token)
  - [OAuth Flow](#oauth-flow)
  - [One-Time Token Handoff](#one-time-token-handoff)
- [Multi-Provider Authentication (AuthProvider)](#multi-provider-authentication-authprovider)
  - [Database Schema](#database-schema)
  - [Encryption](#encryption)
  - [Operations](#operations)
  - [SAML/SSO Status](#samlsso-status)
- [Token Authentication](#token-authentication)
  - [How It Works](#how-it-works)
  - [tokenAuthMiddleware](#tokenauthmiddleware)
- [Token Types](#token-types)
  - [User Token](#user-token)
  - [Organization Token](#organization-token)
  - [OrganizationUser Token](#organizationuser-token)
  - [Space Token](#space-token)
  - [SpaceUser Token](#spaceuser-token)
  - [Token Schema](#token-schema)
- [Auth Middleware Chain](#auth-middleware-chain)
  - [Flow](#flow)
- [Spoof Middleware](#spoof-middleware)
  - [Usage](#usage)
  - [Requirements](#requirements)
- [Validation Middleware](#validation-middleware)
  - [validateSuperadmin](#validatesuperadmin)
- [Who Is a User](#who-is-a-user)

<!-- toc:end -->

Who is the caller: user JWTs, API tokens, the sign-in handshake, OAuth, spoofing, and the middleware that enforces them. What they can do: [PERMISSIONS.md](./PERMISSIONS.md). Client side (forms, guards, auth slice): [FRONTEND/AUTH.md](./FRONTEND/AUTH.md).

## Overview

Two credentials, both populate the same context. Both are bearer-only, and neither is a session: a cookie or a BetterAuth session never authenticates an API request (CI rule `bearer-only-auth`, [SCRIPTS.md](./SCRIPTS.md)).

| Credential | Who presents it | Header | Middleware |
|--------|----------|---------------|------------|
| User JWT | A signed-in user (web, admin and superadmin apps, or anything holding their JWT) | `Authorization: Bearer <jwt>` | `jwtAuthMiddleware` |
| API token | A program (MCP, integrations, CI) | `Authorization: Bearer <key>` or `?token=<key>` | `tokenAuthMiddleware` |

Both set `user`, `organizationUsers`, and configure `permix`.

Why no sessions: a session is server state that every request must look up, and a session cookie is a second way in. Sessions lived on as the real credential under an earlier JWE cookie cache, and a revoked session stayed valid in that cache for up to 7 days. A user JWT is verified from its signature, and revocation checks the JWT's `ver` claim against `User.jwtVersion` ([Revocation and sign-out](#revocation-and-sign-out)).

---

## Sign-in (the BetterAuth handshake)

Located in `apps/api/src/lib/auth.ts`. BetterAuth runs sign-up, sign-in, email verification and OAuth. It still creates a session at the end of each sign-in, because its flows are built around one; `jwtHandoffPlugin` swaps that session for a JWT before the response leaves the API, so the client never holds a session.

### Configuration

```typescript
export const auth = betterAuth({
  database: prismaAdapter(dbAcceptingCreateManyAndUpdateMany, { provider: 'postgresql' }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: appUrls.baseUrls.api,

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    onExistingUserSignUp: /* delete an unverified user's password, then send a link to a user with no Account */,
    sendResetPassword: async ({ user, url }) =>
      emitAppEvent('user.passwordResetRequested', { userId: user.id, emailVerified: …, passwordResetUrl: url }),
    onPasswordReset: /* rotateUserJwts, and verify the email if it was not verified */,
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) =>
      emitAppEvent('user.verificationRequested', { userId: user.id, verificationUrl: url }),
    afterEmailVerification: async (user) => emitAppEvent('user.emailVerified', { userId: user.id }),
  },
  databaseHooks: {
    user: { create: { after: async (user) =>
      user.emailVerified && emitAppEvent('user.emailVerified', …) } },
  },

  socialProviders: { google: /* when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set */ },

  session: { expiresIn: 10 * 60 },          // handshake only

  plugins: authPlugins(),                   // jwt(), oneTimeToken, oauthCallbackToken, jwtHandoffPlugin
  disabledPaths: [/* see below */],
  trustedOrigins: allowedCorsOrigins(),
  secondaryStorage: { get, set, delete, getAndDelete },  // Redis, `redisNamespace.session`
});
```

The plugin list lives in `apps/api/src/lib/auth/authPlugins.ts`. Its order matters: `jwtHandoffPlugin` runs last, after the one-time-token hook has read the new session.

### What lives where

| Piece | What it is | Where it lives |
|-------|-----------|----------------|
| **User JWT** | ES256 JWT, `sub` = `User.id`, `iss` = `aud` = `API_URL`, `iat`, `exp` 30 days | The client. Web apps keep it in localStorage (`packages/ui/src/lib/auth/token.ts`) and send `Authorization: Bearer <jwt>` on every call |
| **Signing keys** | BetterAuth `jwt()` plugin keys, ES256, rotated every 90 days; a retired key stays published for 30 days so JWTs it signed keep verifying | `Jwks` table; the private key is encrypted by the template field encryption (`jwks.privateKey`, [ENCRYPTION.md](./ENCRYPTION.md)) through `apps/api/src/lib/auth/jwksStore.ts`. Public keys at `GET /api/auth/jwks` |
| **Handshake session** | BetterAuth's session for one sign-in. Lives 10 minutes at most; `jwtHandoffPlugin` deletes it as soon as it hands out the JWT | Redis (`secondaryStorage`, `redisNamespace.session`). `storeSessionInDatabase` is off; the Prisma `Session` model is BetterAuth's schema and holds no rows |
| **OAuth one-time token** | Single-use, 1 minute, stored hashed; consumed with Redis `GETDEL` (`getAndDelete`) | Redis |
| **JWT version** | `User.jwtVersion`; every user JWT carries it as `ver`, and a JWT whose `ver` differs is refused. Incrementing it signs the user out everywhere | Postgres, on the `User` row `jwtAuthMiddleware` already loads |

- **Why the signing keys use the template field encryption:** one scheme for secrets at rest, rotated by the existing `rotateEncryptionKeys` job, instead of a second scheme keyed off `BETTER_AUTH_SECRET`.
- **Why 30 days and no refresh token:** revocation is the control, not short expiry. A refresh token would be a second long-lived credential to store, rotate and revoke; incrementing `User.jwtVersion` already ends every JWT a user holds.
- **Email verification is required** for email/password sign-up; the verification email goes out through the `user.verificationRequested` app event. Verifying does not sign the user in; they sign in afterwards.
- **Password reset** goes out through the `user.passwordResetRequested` app event (`password-reset` template, or `account-setup` while the email is unverified). The link is BetterAuth's own `url`, `<API>/api/auth/reset-password/<token>?callbackURL=<reset page URL>`: the requesting app passes its reset page URL (its own origin + `/resetPassword`, BetterAuth's `redirectTo`, checked against `trustedOrigins`), and BetterAuth redirects the click to `<reset page URL>?token=<token>`, or `?error=INVALID_TOKEN` when the token is used or expired. That page posts the token and the new password to `/api/auth/reset-password`. So each app's users land back on the app they asked from. The token is valid one hour and single use and lives in Redis (`secondaryStorage`). `passwordResetUrl` is in `SENSITIVE_FIELD_NAMES`, so the recorded app event stores `[MASKED]`; the `CommunicationLog` row (`variables`, `evaluatedMjml`) and the email jobs' data still hold the link in plaintext, as they do the verification link. An unknown address sends nothing.
- **Until an email is verified, only its inbox chooses the password.** The first sign-up saves the typed password and sends the one verification link, which lives an hour. After that, signing up again and "Send a new link" both send a password reset link (in the `account-setup` email while unverified).
  - *Signing up again:* `onExistingUserSignUp` deletes an unverified user's password (`deletePasswordOfUnverifiedUser`), then sends a password reset link if the user has no `Account` row (`fetchUserHasAccount`). Someone who then opens the first verification link is verified with no `Account`, so signing up again still sends them a link. The link always points at the primary configured frontend (`appUrls.primaryFrontend`); nothing in it comes from the request. The password typed the second time is never saved.
  - *An invited person* already has a `User` (`findUserOrCreateGuest` made it) and no `Account`, so their first sign-up is already "again" and gets the same link.
  - *"Send a new link"* on the sign-up and login pages is `requestPasswordReset`.
  - *Google:* BetterAuth never links a provider to a user whose email is unverified (`account_not_linked`), and we keep that rule. The login page tells the person to choose a password from their inbox first (`/forgotPassword`); that verifies the email, and Google links on the next try.
  - Someone with a verified email and an `Account` gets nothing, and the sign-up page answers the same in every case.
- **A reset link proves the inbox**, so using one also verifies the email (`onPasswordReset` updates `emailVerified: true` and emits `user.emailVerified` inside `db.txn`). Without that, an invited person would choose a password and still be refused at login.
- **Reset pages (web, admin and superadmin):** `/forgotPassword` asks for the address and always gives the same "check your email" answer, so it never reveals whether an account exists. `/resetPassword?token=…` sets the new password, then sends the user to `/login`; `?error=INVALID_TOKEN` or no token shows the invalid-link notice with a way to ask for a new one. Every app's login form links to `/forgotPassword`. Superadmin resets and does two-factor like the other apps.
- **BetterAuth's writes run our hooks.** The adapter gets `dbAcceptingCreateManyAndUpdateMany` ([HOOKS.md](HOOKS.md#libraries-that-call-createmany-or-updatemany)), so its `updateMany` on the credential `Account` during a password reset runs our hooks instead of being blocked.
- **Welcome email** (`welcome` template) is sent only by `user.emailVerified`, once the address is known to be real: BetterAuth's `afterEmailVerification` for email/password sign-ups, `onPasswordReset` for invited people (guests) and anyone whose reset link verifies them, and `databaseHooks.user.create.after` for accounts created already verified (Google). `user.created` fires only for guests (`findUserOrCreateGuest`) and sends no email. `/change-email` is disabled; enabling it needs its own event, because BetterAuth calls `afterEmailVerification` again on an email change.

### jwtHandoffPlugin

`apps/api/src/lib/auth/jwtHandoffPlugin.ts`, a BetterAuth plugin with one after-hook. On every endpoint that produced a new session it:

1. expires the session cookie on the response;
2. on `/callback/*` (the OAuth redirect) stops there, because the one-time token must still resolve to that session;
3. otherwise signs the user's JWT (`issueUserJwt` from `apps/api/src/lib/auth/issueUserJwt.ts`), deletes the session, and replaces the response body with:

```json
{ "token": "<jwt>", "expiresAt": "<ISO time>", "user": { "...": "..." } }
```

That covers `POST /api/auth/sign-in/email`, `POST /api/auth/one-time-token/verify`, `POST /api/auth/sign-up/email` when verification is not required, and BetterAuth's `/change-password` called server-side by [change password](#change-password), where it first calls `rotateUserJwts`.

### Auth Routes

`apps/api/src/routes/api.ts` mounts BetterAuth at `/api/auth/*` behind `authRateLimit`:

```
POST /api/auth/sign-up/email
POST /api/auth/sign-in/email           # → { token, expiresAt, user }
GET  /api/auth/verify-email            # email verification link
POST /api/auth/sign-in/social          # OAuth start
GET  /api/auth/callback/:provider      # OAuth callback (register as the provider redirect URI)
POST /api/auth/one-time-token/verify   # OAuth handoff exchange → { token, expiresAt, user }
GET  /api/auth/jwks                    # public signing keys
```

`disabledPaths` turns every endpoint that acts on a live session into a 404: `/token` (it would mint a JWT from a session), `/get-session`, `/update-session`, `/list-sessions`, `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions`, `/sign-out`, `/update-user`, `/change-email`, `/change-password`, `/verify-password`, `/delete-user`, `/delete-user/callback`, `/link-social`, `/unlink-account`, `/list-accounts`, `/account-info`, `/get-access-token`, `/refresh-token`, `/one-time-token/generate`. `/send-verification-email` is off too, because only the first sign-up sends a verification link. They stay 404 over HTTP. Account changes that need one of them (a password change today) are JWT routes of our own that call BetterAuth's server API through `withThrowawaySession` ([below](#account-changes-through-betterauth-withthrowawaysession)); `disabledPaths` gates only BetterAuth's HTTP router, not `auth.api.*`.

---

## User JWT

### Verification

`apps/api/src/lib/auth/verifyIssuerJwt.ts` is the one verification path. It trusts:

- **this API**, always: issuer and audience `API_URL`, public keys read in-process from the `Jwks` table (no HTTP call to itself, no private key decrypted). The key set is cached 10 minutes, dropped when this process creates a key, and reloaded on an unknown `kid` at most once a second (another instance rotated; a forged `kid` cannot force a read per request);
- **a configured external issuer**, when `AUTH_ISSUER`, `AUTH_JWKS_URL` and `AUTH_AUDIENCE` are all set: keys from `createRemoteJWKSet(AUTH_JWKS_URL)`, cached 10 minutes.

The token's `iss` picks the issuer; an unknown `iss` is refused. `algorithms: ['ES256']` only, so `alg: none` and HS256 are refused; `iss`, `aud`, `exp`, `sub` and `iat` are required; 30 s clock tolerance. `sub` must be a local `User` id.

### jwtAuthMiddleware

`apps/api/src/middleware/auth/jwtAuthMiddleware.ts`. A bearer shaped like a JWT (three dot-separated segments) is verified and its user loaded with `fetchUserWithRelations` (the cached user every request loads) → `setUserContext`. A JWT this API signed must carry the user's current `jwtVersion` as `ver`; a soft-deleted user is refused.

- A JWT-shaped bearer that fails is a **401**, never a fall-through to API-token hashing.
- Unreachable issuer keys are a **503** (retryable, so a WebSocket keeps its identity).
- A JWT is never read from `?token=`: a JWT in a URL ends up in logs and referrers. API tokens keep `?token=`.

### Revocation and sign-out

`rotateUserJwts(userId)` (`apps/api/src/modules/user/services/rotateUserJwts.ts`) is the one writer of `User.jwtVersion`: it increments it through the scoped db client, inside the caller's transaction. Every caller below goes through it; the cache hooks drop the cached user, so the next request with an older JWT is a 401. No Redis lookup and no extra query: the version rides on the user row each request already loads. Why a version, not a timestamp: it needs no clock comparison and no second store. Permissions are not on the JWT, so a role or member change applies on the next request without revoking anything. `jwtVerify` enforces `maxTokenAge` (30 days), so no JWT, external ones included, lives longer than that. A JWT from the configured external issuer carries that issuer's version, not ours, so the version check does not apply to it: rotating here (`/me/rotateJwts`, the admin rotation, password reset or change) does not end it. It ends when it expires (30 days at most), when the user is deleted here, when the issuer stops publishing its key, or, for a `grant` JWT, when the grant inquiry is revoked (read live). Signing out at the issuer is the issuer's job. The cached user row (`fetchUserWithRelations`, 10 minutes) is dropped by the cache hooks on the version bump; if that clear fails (the hook logs Redis errors), an old JWT can work until the cache entry expires, the same bound a role change has.

| What | Revokes |
|---|---|
| Sign out of one browser | Nothing on the server: the SPA drops its JWT |
| `POST /api/v1/me/rotateJwts` | Every JWT this API signed for the caller, on every device: the nuclear option, not a sign-out of one device. User-only (`permission: UserAction.rotateUserJwts` on the user, `actorIsUser` in the schema): an API token cannot rotate its user's JWTs |
| `POST /api/admin/user/:id/rotateJwts` | Every JWT this API signed for that user (superadmin) |
| `redactUser` (`POST /api/v1/me/redact`, `POST /api/admin/user/:id/redact`) | Every JWT of the deleted account (`rotateUserJwts`; the soft-deleted user is refused too) |
| Password reset (BetterAuth `onPasswordReset`) | Every JWT this API signed for that user |
| `POST /api/v1/me/changePassword` | Every JWT this API signed for the caller before the change (jwtHandoffPlugin rotates on `/change-password`); the response carries the new one, or nulls on a spoof |

The web apps sign out on load only when `GET /me` answers 401. Any other failure (a 429, a 503, no network) shows the error and keeps the JWT, so a reload tries again.

`jwtVersion` is never returned: every user response schema is `userResponseSchema` (`apps/api/src/modules/user/schemas/userResponseSchema.ts`, `UserScalarSchema.omit({ jwtVersion: true }).strip()`), `jwtHandoffPlugin` omits it from the sign-in `user`, and BetterAuth declares it `returned: false`, so none of its own responses carry it (a sign-up still waiting for email verification answers with BetterAuth's raw `user`). Nothing accepts it as input: BetterAuth declares it `input: false`, and no route takes a user body.

**Future: profile editing.** No profile-editing route exists yet (FEATURES.md, 🟡 Profile Editing). When it lands, the protection of `jwtVersion` and the other server-owned columns belongs in that route's body schema, not in a new mechanism.

- BetterAuth's `input: false` on `additionalFields` (`platformRole`, `lastLoginAt`, `jwtVersion`, `twoFactorEnabled`) only stops those fields in the request body of BetterAuth's own endpoints. It does nothing for our API routes or for server code calling `db.user.update`.
- Today nothing outside `rotateUserJwts` writes `jwtVersion`: there is no user update route, and BetterAuth's `/update-user` is in `disabledPaths`.
- A `/me` update route's body schema is the guard: accept only profile fields, never `jwtVersion`, `platformRole`, `email` or `lastLoginAt`. Email and password changes get their own JWT-authenticated routes, and a password change calls `rotateUserJwts`, like password reset does. Responses already go through `userResponseSchema`.


### Spoofing and WebSockets

A superadmin's JWT is superadmin, so spoofing rides it ([Spoof Middleware](#spoof-middleware)). A WebSocket's `authenticate` frame carries the JWT as its `authorization` header; `apps/api/src/ws/probe.ts` replays `/api/v1/identify` with it (any credential identifies; a token is a token, with no user), and `reauthorizeOpenSubscriptions` rejects subscriptions whose JWT was revoked or expired.


---

## Account changes through BetterAuth (withThrowawaySession)

BetterAuth already implements the account changes a person makes: changing a password, changing an email, deleting the account, linking a provider. Its endpoints for them act on a live session, and a person here never holds one. So the API keeps those endpoints off HTTP (`disabledPaths`) and calls them server-side, as the person, from a JWT route of its own.

`withThrowawaySession(userId, call)` (`apps/api/src/lib/auth/withThrowawaySession.ts`) is the one way to do that:

1. creates a BetterAuth session for the user with BetterAuth's own `internalAdapter.createSession`, living 60 seconds (Redis TTL), so a crash before cleanup leaves nothing that outlives a minute;
2. builds the request headers BetterAuth's server API reads: the signed session cookie, made exactly as BetterAuth's bearer plugin makes it (`makeSignature` from `better-auth/crypto`, `setRequestCookie` from `better-auth/cookies`). No crypto of our own;
3. runs `call(headers)`, typically `auth.api.<endpoint>({ body, headers })`. Server calls run BetterAuth's hooks, so `jwtHandoffPlugin` still swaps any new session for a JWT;
4. deletes the session in `finally`, whether the call succeeded or threw.

The session token never leaves the helper except inside those headers, and the helper logs nothing. A BetterAuth `APIError` comes out as an `AppError` (`makeError`): a 4xx keeps its status and message; a 5xx becomes a plain 500; a 401 becomes a 409 "try again", because a 401 inside the call means a concurrent account change revoked the throwaway session, not that the caller's JWT is bad. Every call gets its own session, so concurrent calls never share or reuse one.

Why not let the browser hold a short-lived session for one call (the first design): web and API are cross-site on the template's pr and staging hosts (`*.vercel.app`, `*.render.com`), where a SameSite=Lax cookie is never sent and third-party cookies are blocked, and a kept session was reachable through the one-time-token header. A server-side session never reaches a browser at all. The `bearer-only-auth` fence enforces that this file is the only one that builds a session credential: importing or re-exporting a cookie signer (`makeSignature`, `setRequestCookie`, `createHMAC`, …) from better-auth, `@better-auth/*` or better-call, a namespace import of a signer module, or any reference to `createSession`, anywhere else fails CI. The same fence names who may call the helper: importing `withThrowawaySession` (import, re-export, dynamic `import()`, `require`) outside `THROWAWAY_SESSION_CALLERS` in `scripts/ci/rules/lib/bearerOnlyAuth.ts` (today `meChangePassword` and `verifyUserPassword`) fails CI, so each new caller is a one-line addition a reviewer sees.

### Change password

`POST /api/v1/me/changePassword` (`apps/api/src/modules/me/routes/meChangePassword.ts`), body `{ currentPassword, newPassword }`, response `{ token, expiresAt }`:

- **Who:** a user. `permission: UserAction.changePassword` on the user, `actorIsUser` in the schema: an API token cannot change its user's password, whatever it holds. Because the route sets `forbid: { tokens: true, batch: true }`, API tokens are forbidden even for superadmins. A superadmin spoofing a user can change that user's password like any other action (no spoof guard, JWT only); the response is then `{ token: null, expiresAt: null }`, so the spoofed user's new JWT never leaves the API, and the UI keeps its own JWT while spoofing or when the answer has no JWT. A superadmin cannot be spoofed ([Spoof Middleware](#spoof-middleware)), so a superadmin never changes their own password through a spoof.
- **Not in a batch:** the route sets `forbid: { tokens: true, batch: true }`, which emits `x-forbid-tokens: true` and `x-forbid-batch: true` in OpenAPI; a batch that reaches it is refused before anything runs ([BATCH.md](./BATCH.md#routes-that-cannot-batch)).
- **Limits:** `newPassword` length comes from `passwordLength` (`packages/shared/src/auth/passwordLength.ts`, also used by the web form), the same constants `auth.ts` gives BetterAuth as `minPasswordLength`/`maxPasswordLength`; outside them is a 422 before BetterAuth runs. Rate limits: the `/api/auth` IP bucket (`authRateLimit`, 60 a minute) first, and a per-user bucket (`credentialChangeRateLimit`, 5 a minute) after `forbid` has refused tokens, so a stolen JWT can't guess the current password from rotating IPs and a refused token can't use up its person's attempts.
- **What runs:** `withThrowawaySession(user.id, (headers) => auth.api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers }))`. BetterAuth verifies the current password and hashes the new one; a wrong current password is its 400 `Invalid password`, and nothing changes. `revokeOtherSessions` deletes every BetterAuth session of the user and creates a new one; `jwtHandoffPlugin` sees `/change-password`, calls `rotateUserJwts` before signing (every older JWT is a 401 from now on), signs the new JWT through the same path sign-in uses, stamps `lastLoginAt` (the person just proved the password) and deletes that session.
- **Response check:** the controller checks BetterAuth's answer is a JWT handoff (`safeParse`); if the hook ever did not run, BetterAuth's own body (which carries a session token) fails that check and the request is a plain 500, never a leak.
- **One transaction:** the controller runs the whole call in `db.txn`. BetterAuth writes through `prismaAdapter(db)`, so the password and `rotateUserJwts` share it: if the rotation or the signing throws, the call is a 500 and the old password stands. Sessions live in Redis (`secondaryStorage`), outside the transaction; the throwaway session and BetterAuth's new one are both deleted in a `finally`, so a failed call leaves no session behind.
- An account with no password (Google only) gets BetterAuth's 400 `Credential account not found`.

### The same pattern for the next account changes

The same `withThrowawaySession` pattern is reused by `apps/api/src/lib/auth/verifyUserPassword.ts` to verify a user's current password before first-time 2FA enrollment on email/password accounts.

---

## Two-Factor Authentication (Passkey + TOTP)

Strict second-factor authentication using WebAuthn passkeys (`@simplewebauthn/server` + `@simplewebauthn/browser`) and RFC 6238 TOTP authenticator apps (`otpauth` + Redis single-use replay guard; no SMS/phone/email OTP), controlled by `REQUIRE_TWO_FACTOR` (`false` in `template`, `true` in `kingdom`).

### Auth Middleware & 2FA Flow

```mermaid
flowchart LR
  Req["Incoming /api Request"] --> Jwt["jwtAuthMiddleware\n(verifies ES256 JWT;\nsets jwtIsPlatformIssued,\njwtTwoFactorVerified,\njwtTwoFactorVerifiedAt)"]
  Jwt --> Tok["tokenAuthMiddleware\n(resolves API token)"]
  Tok --> Gate["requireTwoFactorSessionMiddleware\n(gates interactive JWT users\nvia routeMatcher BEFORE spoofing)"]
  Gate --> Spoof["spoofMiddleware\n(refuses spoofing on pre-2FA JWT;\nsets spoofedBy + target user)"]
  Spoof --> Audit["auditActorMiddleware -> apiRateLimit"]
  Audit --> Forbid["RouteArgs.forbid\n(makeForbidMiddleware:\ntokens / jwt / spoof / batch)"]
  Forbid --> Route["Route Middleware & Controller"]
```

```mermaid
sequenceDiagram
  participant C as Client
  participant BA as /api/auth/* (jwtHandoffPlugin)
  participant API as /api/v1/me/twoFactor/*
  participant DB as Postgres + Redis

  C->>BA: Sign in (email or OAuth OTT)
  BA->>DB: Stamp lastLoginAt + delete BetterAuth session
  alt 2FA disabled & not required
    BA-->>C: 30d User JWT
  else 2FA enabled or REQUIRE_TWO_FACTOR=true
    BA-->>C: 15m pre-2FA User JWT (no twoFactor claim)
    C->>API: GET /api/v1/me
    API-->>C: User + empty rosters + twoFactorAction ('enroll' | 'verify')
    alt First-time enrollment
      C->>API: POST totp/start or passkey/options (assertEnrollmentAuthorization)
      API->>DB: Store encrypted pending secret / WebAuthn challenge in Redis
      C->>API: POST totp/confirm or passkey/confirm
      API->>DB: Verify factor -> ensureTwoFactorRow -> enableUserTotp / registerUserPasskey
      API-->>C: Backup codes (once) + 30d User JWT (twoFactor: true, twoFactorVerifiedAt: iat)
    else Existing 2FA verification (or 15m re-verify)
      C->>API: POST twoFactor/verify (totp | passkey | backupCode)
      API->>DB: verifyUserFactor (replay-guarded TOTP / WebAuthn counter / scrypt backup code)
      API-->>C: 30d User JWT (twoFactor: true, twoFactorVerifiedAt: iat)
    end
  end
```

- **Models:** `TwoFactor` (1:1 per user: AES-256-GCM encrypted `totpSecret` via `ENCRYPTED_MODELS`, `totpVerifiedAt`, scrypt-hashed 80-bit `backupCodeHashes`) and `Passkey` (1:N WebAuthn credentials scoped by `rpId`, `Float` `counter`). Both are audit-logged, never revived on user revive (`skipRevive`), and scrubbed/soft-deleted by `redactUser`.
- **Pre-2FA sign-in handoff (`jwtHandoffPlugin`):** Both email/password (`/sign-in/email`) and Google OAuth (`/one-time-token/verify`) always exchange the BetterAuth handshake session for a User JWT and delete the session immediately. When `REQUIRE_TWO_FACTOR` is true or `user.twoFactorEnabled` is true, `jwtHandoffPlugin` issues a short-lived **15-minute** pre-2FA JWT (`PRE_TWO_FACTOR_JWT_TTL_SECONDS`, without `twoFactor: true`). There are no unauthenticated 2FA challenge routes.
- **Platform-issued JWTs (`jwtIsPlatformIssued`):** `jwtAuthMiddleware` distinguishes JWTs signed by this API (`claims.iss === userJwtIssuerUrl()`) from optional external OIDC/JWKS issuers (`AUTH_ISSUER` / `AUTH_JWKS_URL`). Only platform-issued JWTs are checked against `user.jwtVersion`, trusted for `twoFactor` / `twoFactorVerifiedAt` claims, and refreshed on 2FA enrollment/verification.
- **JWT claim & API enforcement (`requireTwoFactorSessionMiddleware`):** Runs **before** `spoofMiddleware` in `apps/api/src/routes/api.ts`, so `c.get('user')` is always the real authenticated caller (`spoofMiddleware`, `requireTwoFactorSessionMiddleware`, and `meRead` all call the single shared `pendingTwoFactorAction(c, user)` helper). Uses the typed tuple `makeRouteMatcher` (`apps/api/src/lib/http/routeMatcher.ts`, e.g. `['POST', '/api/v1/me/twoFactor/verify']`) to allowlist pre-2FA paths:
  - Read-only `GET /api/v1/me` (returning `twoFactorAction: 'enroll' | 'verify' | null` with tenant rosters redacted while `twoFactorAction` is set) and `GET /api/v1/me/twoFactor`.
  - If `pendingTwoFactorAction` returns `'enroll'`, only the 4 enrollment endpoints (`POST /api/v1/me/twoFactor/totp/{start,confirm}`, `POST /api/v1/me/twoFactor/passkey/{options,confirm}`) are allowed; everything else returns `403 TWO_FACTOR_ENROLLMENT_REQUIRED`.
  - If `pendingTwoFactorAction` returns `'verify'`, only `POST /api/v1/me/twoFactor/verify` and `POST /api/v1/me/twoFactor/verify/passkey/options` are allowed; everything else returns `403 TWO_FACTOR_VERIFICATION_REQUIRED`. Completing enrollment or verification trades the 15-minute pre-2FA JWT for a 30-day `twoFactor: true` JWT with `twoFactorVerifiedAt: iat`.
- **Declarative `RouteArgs.forbid` (`forbidAuthMiddleware`):** Routes declare `forbid: { tokens?: boolean; jwt?: boolean; spoof?: boolean; batch?: boolean }` on `RouteArgs`. `makeForbidMiddleware` accumulates every violated rule and throws a single error with all violations in `details` (`403` when any credential/spoof violation is present, `400` if batch-only); `toOpenApi` emits `x-forbid-tokens`, `x-forbid-jwt`, `x-forbid-spoof`, and `x-forbid-batch` (`true`) directly on the OpenAPI operation; `securityForRoute` omits forbidden schemes from OpenAPI `security`. **Why `forbid` lives on routes instead of the ReBAC permission schema:** superadmins always pass permission-schema checks by design, whereas credential/transport boundaries must still enforce on superadmins too ([PERMISSIONS.md § Person-Only Actions](./PERMISSIONS.md#person-only-actions)).
- **Self-service management:** `GET /api/v1/me/twoFactor` and `POST /api/v1/me/twoFactor/*` (including `passkey/rename` and `passkey/delete`), guarded by `forbid: { tokens: true, spoof: true, batch: true }`, `twoFactorRateLimit`, and `UserAction.manageTwoFactor`. Pending TOTP secrets are encrypted in Redis via `encryptField`. When `REQUIRE_TWO_FACTOR` is enabled, removing the last remaining factor returns `422` for regular users; superadmins are exempt so they can reset their own last factor cleanly (which clears backup codes, sets `twoFactorEnabled = false`, and rotates JWTs).
- **Recent 2FA re-verification (`RouteArgs.requireRecentTwoFactor` / `assertRecentTwoFactor`) & superadmin API token guard (`assertNotSuperadminTokenWithTwoFactor`):** Routes that always enforce recent 2FA declare `requireRecentTwoFactor: true` alongside `forbid: { tokens: true }` on `RouteArgs` (`routeTwoFactorMiddleware` runs `assertRecentTwoFactor` after `routeAuthorizationMiddleware`, and `toOpenApi` emits `x-require-recent-two-factor: true`). Sensitive mutations (`meChangePassword`, `meRedact`, `adminUserResetTwoFactor`, token creation/escalation via `createToken`/`tokenUpdate`/`tokenCreateManyEntitlements`, and 2FA/passkey mutations once 2FA is active) require a fresh `twoFactorVerifiedAt` claim (within **15 minutes**, `TWO_FACTOR_REVERIFY_TTL_SECONDS`) on the User JWT obtained via `POST /api/v1/me/twoFactor/verify` (`method: 'totp' | 'backupCode' | 'passkey'`). Missing/expired verification returns `403` with `details: [{ code: 'TWO_FACTOR_REVERIFY_REQUIRED', methods, actions }]`. On the 3 token-management routes that still accept API tokens, `assertNotSuperadminTokenWithTwoFactor` runs as a separate unitary check so superadmin API tokens cannot bypass 2FA on 2FA-enabled accounts.
- **Emergency superadmin reset:** `POST /api/admin/user/:id/resetTwoFactor` (`forbid: { tokens: true, batch: true }`, signed-in superadmin JWT + recent 2FA verification) scrubs `TwoFactor` in-place, soft-deletes all user `Passkey` rows, clears pending Redis setups/challenges, sets `User.twoFactorEnabled = false`, and revokes every active JWT via `rotateUserJwts`.

Not built; each is a JWT route plus one `withThrowawaySession` call, keeping BetterAuth's endpoint in `disabledPaths`:

| Change | BetterAuth server call | Notes |
|---|---|---|
| Change email | `auth.api.changeEmail({ body: { newEmail, callbackURL }, headers })` | BetterAuth mails the verification link; the link's `/verify-email` finishes the change with no session. Rotate JWTs only if email is an identity claim somewhere |
| Delete account | `auth.api.verifyPassword({ body: { password }, headers })`, then our `redactUser` | BetterAuth only checks the password; deletion stays ours (soft delete, audit, `rotateUserJwts`) |
| Link Google | `auth.api.linkSocialAccount({ body: { provider: 'google', callbackURL }, headers })` returns the provider URL | The OAuth callback needs the session after the redirect, so this one must not delete it in `finally`: it needs a variant that lets the session live to the callback (as the sign-in OAuth session does) |
| Set a first password (Google-only user) | `auth.api.setPassword({ body: { newPassword }, headers })` (server-only in BetterAuth) | Same shape as change password |

---

## OAuth + One-Time Token

Server side: `apps/api/src/lib/auth/oauthHandoffPlugins.ts` and `jwtHandoffPlugin.ts`. Client side: `packages/ui/src/lib/auth/signIn.ts` and `AuthCallbackPage` ([FRONTEND/AUTH.md](./FRONTEND/AUTH.md#oauth-callback)).

### OAuth Flow

1. **User clicks OAuth provider** (e.g., "Continue with Google")
2. **Frontend calls BetterAuth** via `client.signIn.social({ provider, callbackURL })`
3. **BetterAuth redirects** to the OAuth provider
4. **User authenticates** with provider
5. **Provider redirects to the API** at `{API_URL}/api/auth/callback/<provider>` — register this as the redirect URI with the provider
6. **API mints a one-time token** and redirects to `/auth/callback#ott=...`; the session cookie on that redirect is expired
7. **Callback page exchanges it** via the store's `auth.completeOAuthSignIn()`:
   - `POST /api/auth/one-time-token/verify` returns `{ token, expiresAt, user }`; `jwtHandoffPlugin` deletes the session
   - `storeJwtHandoff()` stores the JWT
   - Hydrate user data via `fetchAndHydrateMe()`
   - Navigate to redirectTo destination

### One-Time Token Handoff

The OAuth callback is a browser redirect, so the API cannot hand the SPA a JSON body there. `oauthHandoffPlugins()` bridges it:

- `oneTimeToken({ setOttHeaderOnNewSession: true })` mints a single-use token (1 minute, stored hashed) for every new session
- `oauthCallbackToken` moves that token onto the callback redirect as `#ott=` — a fragment, so it never reaches server logs or referrers
- The browser can't mint tokens itself (`disableClientRequest`, and `/one-time-token/generate` is disabled); verify consumes atomically via Redis `GETDEL` (`secondaryStorage.getAndDelete`)

Neither the session nor the JWT appears in a URL. The one-time token resolves only to the callback's 10-minute session, and its cookie is already expired.

See [FRONTEND/AUTH.md](./FRONTEND/AUTH.md) for the client side.

---

## Multi-Provider Authentication (AuthProvider)

**Location:** `apps/api/src/modules/authProvider/`, organization routes in `apps/api/src/modules/organization/`.

Two sources of providers:

1. **Platform providers** — not rows. `configuredPlatformProviders()` (`apps/api/src/lib/auth/platformProviders.ts`) lists Google and GitHub when their `*_CLIENT_ID` / `*_CLIENT_SECRET` env vars are set. Only Google is wired into BetterAuth `socialProviders` today.
2. **Organization providers** — `AuthProvider` rows, one org each, secrets encrypted.

### Database Schema

```prisma
enum AuthProviderType {
  EMAIL
  OAUTH
  SAML
}

model AuthProvider {
  id             String           // uuidv7
  deletedAt      DateTime?
  type           AuthProviderType
  provider       String           // 'google', 'github', 'okta', 'azure-ad'
  name           String           // display name
  enabled        Boolean          @default(true)
  organizationId String           // required: org-specific providers only
  config         Json             // public config, safe to return
  encryptedSecrets           String  // AES-256-GCM ciphertext, never returned
  encryptedSecretsMetadata   Json
  encryptedSecretsKeyVersion Int

  @@unique([organizationId, provider, type])
}
```

### Encryption

```typescript
import { encryptField, decryptField } from '@template/db/lib/encryption/fieldEncryption';

const encrypted = await encryptField('authProvider', 'secrets', { ...data, secrets });
const secrets = await decryptField('authProvider', 'secrets', authProvider);
```

Provider credentials are encrypted, never hashed: the server must decrypt them to call the provider. AES-256-GCM with AAD bound from the encryption registry; the key version column supports rotation. See [ENCRYPTION.md](./ENCRYPTION.md).

### Operations

| Operation | Who | Notes |
|-----------|-----|-------|
| `authProviderReadMany` | public | Platform providers, for login/signup pages |
| `organizationReadAuthProvider` | public (no auth middleware; login page calls it) | `{ platform, organization }`; secrets omitted, non-owners see enabled providers only |
| `organizationCreateAuthProvider` | org owner | Encrypts `secrets` |
| `authProviderUpdate` | `own` on the provider | `organizationId`, `type`, `provider` and encrypted columns are sanitized; new `secrets` re-encrypt |
| `authProviderDelete` | `own` on the provider | |
| `adminAuthProviderReadMany` | superadmin | `/api/admin/authProvider` |

### SAML/SSO Status

Schema and encryption support SAML rows; sign-in does not. The client throws `SAML authentication not yet implemented`. Remaining: BetterAuth SAML plugin, metadata parsing, JIT provisioning. See [AUTH-003](../../tickets/AUTH-003-saml-sso.md).

---

## Token Authentication

Located in `apps/api/src/middleware/auth/tokenAuthMiddleware.ts`; the sign-in itself is `fetchTokenContext` (`apps/api/src/lib/context/fetchTokenContext.ts`), which `refreshUserContext` re-runs between batch rounds. API key authentication.

### How It Works

1. Extract token from `Authorization: Bearer <token>` header OR `?token=<token>` URL param
2. Hash token with SHA-256
3. Look up the token row by hash (cached in Redis with 10-minute TTL, with `includeTargetEntitlements('Token')` and no owner relations)
4. Validate: `isActive`, not expired
5. `hydrate('token', row)`: each owner record (user, organization, space, `OrganizationUser`, `SpaceUser`, integration) is read with `fetchCachedRecordWithTargetEntitlements` under its own cache key, live-scoped
6. Refuse when the owner the token's `ownerModel` names is absent; a member owner also needs its user and tenant rows. A removed or soft-deleted member, or a deleted user, org or space, authenticates no one
7. Set context based on token type

URL token is useful for email links and file downloads (where headers can't be set). Only API tokens are read from the URL; a user JWT never is.

**Security:** The token row is cached for 10 minutes and its key clears on every Token write, so a revoked token stops working on the next request. The owner records are never copied into the token's entry: the cache hook (`cacheKeysByModel`) clears their keys when they change, so a demoted member, a removed member and a revoked superadmin take effect on the next request. `lastUsedAt` is touched on cache miss only.

### tokenAuthMiddleware

```typescript
const authenticateToken = async (c: Context<AppEnv>) => {
  const apiKey = authorization?.startsWith('Bearer ') ? authorization.slice(7) : urlToken;
  if (!apiKey) return;

  const keyHash = createHash('sha256').update(apiKey).digest('hex');
  const signIn = await fetchTokenContext(keyHash);  // cached row → isActive/expiresAt → hydrate → owner present
  if (!signIn) return;
  if (signIn.fetched) await db.token.update({ where: { id: signIn.context.token.id }, data: { lastUsedAt: new Date() } });
  await setTokenContext(c, signIn.context);  // the actor is actorFromRecordOmittingSensitiveFields(Token, the token's scalar columns)
  c.set('authCredentialKind', 'token');
};

export const tokenAuthMiddleware = async (c: Context<AppEnv>, next: Next) => {
  if (!c.get('user') && !c.get('token')) {
    try {
      await authenticateToken(c);
    } catch (err) {
      log.warn('token auth lookup failed', { err }, LogScope.auth);
    }
  }
  await next();
};
```

`jwtAuthMiddleware` runs first and claims every JWT-shaped bearer; API keys are hex and never look like a JWT. A bearer that is neither (a BetterAuth session token, say) misses the lookup and authenticates no one.

---

## Token Types

Defined by `TokenOwnerModel` enum:

### User Token

```
ownerModel: 'User'
userId: set
organizationId: null
```

- Tied to a specific user
- Has access to all user's orgs (restricted by token's role/entitlements)
- Used for personal API access

### Organization Token

```
ownerModel: 'Organization'
userId: null
organizationId: set
```

- No user context, org-level only: a machine key the organization holds itself
- Has access only to the specific org
- Permissions set by token's role/entitlements
- Used for org-level integrations, CI/CD
- Issued by `organizationCreateToken` (`apps/api/src/modules/organization/controllers/organizationCreateToken.ts`), through `createToken` like every create-token route ([PERMISSIONS.md § Minting a Token](./PERMISSIONS.md#minting-a-token))

### OrganizationUser Token

```
ownerModel: 'OrganizationUser'
userId: set
organizationId: set
```

- Tied to a user's member row in a specific org
- Has access only to that org
- Permissions are the token's own role and entitlements, narrowed to the member row's table and capped live by it; `full` installs the member row's table as-is
- Used for scoped access to a single org

### Space Token

```
ownerModel: 'Space'
userId: null
organizationId: set
spaceId: set
```

- No user context, space-level only
- Has access to the specific space within an org
- Permissions set by token's role/entitlements
- Used for space-level integrations
- Issued by `spaceCreateToken` (`apps/api/src/modules/space/controllers/spaceCreateToken.ts`), through `createToken`

### SpaceUser Token

```
ownerModel: 'SpaceUser'
userId: set
organizationId: set
spaceId: set
```

- Tied to a user's member row in a specific space
- Has access only to that space
- Permissions are the token's own role and entitlements, narrowed to the space member row's table and capped live by it; `full` installs that table as-is
- Used for scoped access to a single space

### Token Schema

```prisma
model Token {
  id        String   @id @default(dbgenerated("uuidv7()"))
  name      String
  keyHash   String   @unique
  keyPrefix String   // First 8 chars for identification

  // Polymorphic ownership
  ownerModel     TokenOwnerModel
  userId         String?
  organizationId String?
  spaceId        String?

  // Relations
  user             User?
  organization     Organization?
  organizationUser OrganizationUser?
  space            Space?
  spaceUser        SpaceUser?

  // Permissions (entitlements are Entitlement rows targeted at the token: targetEntitlements)
  role         Role?
  full         Boolean @default(false)

  integrationId String?   // optional link to an Integration

  // Rate limiting
  rateLimitPerSecond Int?

  // Lifecycle
  expiresAt  DateTime?
  lastUsedAt DateTime?
  isActive   Boolean @default(true)
}

enum TokenOwnerModel {
  User
  Organization
  OrganizationUser
  Space
  SpaceUser
}
```

---

## Auth Middleware Chain

Order matters. Applied in `apps/api/src/routes/api.ts`:

```typescript
apiRouter.use('*', corsMiddleware);
apiRouter.use('*', prepareRequestMiddleware);              // 1. Initialize context
apiRouter.route('/telemetry/browser', …);        // Public, before auth
apiRouter.route('/internal', internalRouter);    // Shared-secret auth only
apiRouter.use('/auth/*', authRateLimit);         // BetterAuth: the sign-in handshake
apiRouter.all('/auth/*', (c) => auth.handler(c.req.raw));
apiRouter.route('/unsubscribe', …);              // Public, signed link
apiRouter.use('*', jwtAuthMiddleware);                  // 2. User JWT
apiRouter.use('*', tokenAuthMiddleware);                // 3. API token
apiRouter.use('*', requireTwoFactorSessionMiddleware);  // 4. 2FA session gating (before spoofing)
apiRouter.use('*', spoofMiddleware);                    // 5. Superadmin spoofing (after user is resolved)
apiRouter.use('*', auditActorMiddleware);               // 6. Actor context for audit logs
apiRouter.use('*', apiRateLimit);
```

A JWT-shaped bearer is the user's JWT; any other bearer is looked up as an API token.
Spoof runs last so a superadmin can spoof through either credential.

| Problem | Use | Read | Signs you're bypassing it |
|---|---|---|---|
| Ask "would this caller be allowed this route?" without running it: "check the socket may read this channel" | **isAuthProbe** · primitive `apps/api/src/lib/utils/authProbe.ts#isAuthProbe` — the request carries the per-boot `x-auth-probe` secret; `makeController` answers 204 after the whole middleware chain and validation pass, without running the handler | [WEBSOCKETS.md](./WEBSOCKETS.md) (subscribe authorization, `apps/api/src/ws/probe.ts`) | a second permission check written for the socket path; calling the controller's service directly to test access |
| Let the server's own stream probes skip rate limits | **isSystemProbe** · primitive `apps/api/src/lib/utils/authProbe.ts#isSystemProbe` — true only for the system probe secret (`apps/api/src/ws/streamProbe.ts`); `enforceRateLimit` skips it, so no limit counts it | [REDIS.md § Rate Limiting](./REDIS.md#rate-limiting-limit) | a header or flag of your own to exempt internal calls from limits |

### Flow

```
Request
  ↓
prepareRequestMiddleware
  - user: null, token: null, permix: empty
  ↓
jwtAuthMiddleware
  - JWT-shaped bearer → verify, load the user, check `ver` against `jwtVersion`, setUserContext()
  - Invalid or revoked JWT → 401; issuer keys unreachable → 503
  - Otherwise pass through unchanged
  ↓
tokenAuthMiddleware
  - If already has user or token → skip
  - If valid Bearer/URL token matches a Token row → setTokenContext(), authCredentialKind = 'token'
  - Otherwise pass through unchanged
  ↓
requireTwoFactorSessionMiddleware
  - 2FA session gating (before spoofing)
  ↓
spoofMiddleware
  - If superadmin + spoof header → replace user context
  - Sets spoofedBy to original admin
```

---

## Spoof Middleware

Located in `apps/api/src/middleware/auth/spoofMiddleware.ts`. Allows superadmins to act as other users.

```typescript
export const spoofMiddleware = async (c: Context<AppEnv>, next: Next) => {
  // why: batch sub-requests inherit the parent batch's already-resolved identity and cannot re-spoof
  if (isBatchSubRequest(c)) return next();
  const spoofer = actingUser(c);
  if (!spoofer || !isSuperadmin(c)) return next();

  const rawEmail = c.req.header(SPOOF_USER_EMAIL_HEADER);
  if (!rawEmail) return next();

  if (pendingTwoFactorAction(c, spoofer)) {
    throw makeError({
      status: 403,
      message: 'Two-factor verification is required before spoofing another user',
    });
  }

  const spoofEmail = normalizeEmail(rawEmail);

  const spoofedBasic = await fetchUserByEmail(spoofEmail);
  if (!spoofedBasic) return next();
  if (isSuperadminUser(spoofedBasic))
    throw makeError({ status: 403, message: 'A superadmin cannot be spoofed' });

  const spoofedUser = await fetchUserWithRelations(spoofedBasic.id);
  if (!spoofedUser) return next();

  c.set('spoofedBy', spoofer);
  c.set('token', null);
  await setUserContext(c, spoofedUser);
  c.header(SPOOFING_USER_EMAIL_HEADER, spoofer.email);
  c.header(SPOOFED_USER_EMAIL_HEADER, spoofEmail);
  c.header(SPOOFED_USER_ID_HEADER, spoofedUser.id);

  await next();
};
```

### Usage

```bash
curl -H "Authorization: Bearer <jwt>" \
     -H "x-spoof-user-email: target@example.com" \
     https://api.example.com/api/v1/me
```

### Requirements

- Caller must be authenticated as superadmin
- Target user must exist
- Target must not be a superadmin, the caller included (403)
- Original admin tracked in `spoofedBy` for audit

---

## Validation Middleware

Use these after auth to enforce requirements:

### validateSuperadmin

Requires superadmin:

```typescript
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';

router.get('/admin/users', validateSuperadmin, handler);  // 403 if not superadmin
```

---

## Who Is a User

Only a user JWT or a superadmin spoof makes the request a user (`c.get('user')`). A token never does: it is a Token actor `{ model: 'Token', record }`, and what it may do is its permissions over its owner's table. Routes name their action; there is no "is there a user" middleware.

| Credential | `c.get('user')` | `actingUser(c)` (the `/me` resource) |
|------------|-----------------|-------------------------------|
| User JWT | the user | the user |
| Spoof (a superadmin on any credential) | the spoofed user, token set aside | the spoofed user |
| User token | none | its user |
| Any other token | none | none: `/me` answers 401 |

`GET /api/v1/identify` answers for any credential: the actor `{ model, record }` the rules see, the record being the user, or the token's own columns, without the model's sensitive fields.

A token held by a user (User, OrganizationUser, SpaceUser) is superadmin when its user is, and can spoof. A spoof is a superadmin and an email: the request becomes that user and the token is set aside; `spoofedBy` records who.
