# Frontend Authentication

<!-- toc:start -->

## Contents

- [Architecture](#architecture)
- [Unified Auth Method](#unified-auth-method)
- [Pages and Forms](#pages-and-forms)
- [useAuthProviders](#useauthproviders)
- [OAuth Callback](#oauth-callback)
- [Guards](#guards)
- [Auth Slice](#auth-slice)
- [Change Password](#change-password)
- [Navigation Helpers](#navigation-helpers)
- [Security](#security)
- [Testing](#testing)
- [Key Files](#key-files)

<!-- toc:end -->

Sign-in, sign-up, OAuth callback, guards and the auth slice in `@template/ui`. Backend sign-in handshake, user JWTs, tokens and middleware: [AUTH.md](../AUTH.md). Permission checks: [PERMISSIONS.md](../PERMISSIONS.md#frontend-checks).

## Architecture

- **One BetterAuth client, in the store.** The auth slice creates it once (`auth.client`, `better-auth/client` with `oneTimeTokenClient`); signed-out calls (sign in and up, OAuth, the OAuth one-time-token exchange, forgot and reset password) go through the slice's actions (`signIn`, `signUp`, `completeOAuthSignIn`, `requestPasswordReset`, `resetPassword`), which hand that client to the `lib/auth` functions. Nothing else creates a client. Signed-in account changes (change password, two-factor) go through the SDK's `/me` routes instead.
- **User JWT in localStorage.** Email sign-in, sign-up without verification and the OAuth callback all answer with `{ token, expiresAt, user }`; `storeJwtHandoff` (`packages/ui/src/lib/auth/storeJwtHandoff.ts`) checks that shape and calls `setToken(token, expiresAt)` (`auth_token` / `auth_token_expiry`). The stored JWT is read only through `packages/ui/src/lib/auth/token.ts`: `fetchStoredTokenAndClearIfExpired` (the raw value), `isTokenValid` (present and unexpired), `storedTokenExpiry` and `clearToken`; never read `localStorage` or compare the expiry by hand. Every API call and the websocket `authenticate` frame send `Authorization: Bearer <jwt>`. The client never holds a session.
- **`/me` hydrates the store.** `fetchAndHydrateMe` loads the user, organizations, spaces and space memberships, then runs `permissions.installPermissionsForUser(me)`.

**Email/password:**
```
signIn({ type: 'email', email, password })
  ↓
client.signIn.email → { token: jwt, expiresAt } → storeJwtHandoff()
  ↓
fetchAndHydrateMe() → permissions.installPermissionsForUser()
  ↓
navigateKeepingSearchParams(redirectTo || '/dashboard', 'context')
```

**OAuth:**
```
signIn({ type: 'oauth', provider })
  ↓
client.signIn.social → provider → API callback
  ↓
API redirects to /auth/callback#ott=<one-time token>
  ↓
AuthCallbackPage: completeOAuthSignIn(ott) → { token: jwt, expiresAt } → storeJwtHandoff()
  ↓
fetchAndHydrateMe() → navigate(localStorage.authRedirectTo || '/dashboard')
```

The JWT never travels in a URL; only the single-use `ott` does, in the fragment. See [AUTH.md → One-Time Token Handoff](../AUTH.md#one-time-token-handoff).

---

## Unified Auth Method

**Location:** `packages/ui/src/lib/auth/types.ts`

```typescript
type AuthMethod =
  | { type: 'email'; email: string; password: string; name?: string }
  | { type: 'oauth'; provider: string; callbackURL?: string }
  | { type: 'saml'; provider: string; email?: string };

signIn(method: AuthMethod): Promise<SignInResult>
signUp(method: AuthMethod): Promise<SignInResult>

type SignInResult =
  | { status: 'authenticated' }
  | { status: 'verification-pending'; email: string }
  | { status: 'redirecting' };
```

- **Two-factor sign-in & enrollment (`redirectAfterLogin` → `redirectAfterTwoFactor`):** Email and OAuth sign-in always return a User JWT (15-minute pre-two-factor JWT when two-factor enrollment or verification is required). `fetchAndHydrateMe` stores `twoFactorAction: 'enroll' | 'verify' | null` from `GET /api/v1/me`. `LoginForm` and `AuthCallbackPage` call `redirectAfterLogin` (`packages/ui/src/lib/routeRedirect.ts`), which takes one of three explicit paths without a double redirect: `'enroll'` → `/twoFactor?redirectTo=...`, `'verify'` → `/twoFactor?redirectTo=...`, or `null` → `redirectTo || '/dashboard'`. `redirectToLoginUnlessAuthenticated` in `authGuard.ts` backs that up as the direct-URL safety net, preserving `['org', 'space', 'spoof', 'flow']` (`/twoFactor` is in `isOnFlowPath`'s `ALWAYS_ON_PATH` so active flows stay alive). Once enrollment or verification completes, `TwoFactorPage` awaits `refreshMe()` and calls `redirectAfterTwoFactor` to continue to `redirectTo`; the step the user finished stays on screen, inert, until the next page is there, and a failed refresh shows "Try again" in its place.
- **Profile security & 15-minute re-verification:** `UserProfilePage` mounts `TwoFactorSecurityCard` below `ChangePasswordCard` for passkeys (`@simplewebauthn/browser`), TOTP setup/rotation, and backup code regeneration. When a sensitive mutation returns `403 TWO_FACTOR_REVERIFY_REQUIRED`, `showApiErrorToast` (and `TwoFactorSecurityCard`'s inline error banner) offers a **Verify 2FA** action button (same pattern as `reauthenticate`'s Login button) that navigates to `/twoFactor` and returns once verified — keeping `apiMutation` and `createAppQueryClient` completely free of two-factor retry/intercept machinery.

- `signIn` / `signUp` live in `packages/ui/src/lib/auth/{signIn,signUp}.ts`; the store wraps them (`auth.signIn`, `auth.signUp`).
- `signUp` with email requires `name`. The API requires email verification, so a new account usually returns `verification-pending` and stays logged out. `signIn` returns the same for an address that is not verified yet.
- `saml` throws `SAML authentication not yet implemented` (see [AUTH-003](../../../tickets/AUTH-003-saml-sso.md)).
- OAuth defaults: `callbackURL` = `${origin}/auth/callback`, `errorCallbackURL` = `${origin}/login`.

---

## Pages and Forms

Pages are thin; the forms own their state and read the store directly (no prop drilling).

| File | Role |
|------|------|
| `packages/ui/src/pages/LoginPage.tsx` | `LoginPage({ hideSignUp? })` renders `LoginForm`, links to signup with `navigateToSignUp(currentAppStore, true)` and to forgot-password with `navigateToForgotPassword(currentAppStore, true)` |
| `packages/ui/src/pages/SignUpPage.tsx` | `SignUpPage` renders `SignUpForm`, links to login with `navigateToLogin(currentAppStore, true)` |
| `packages/ui/src/pages/ForgotPasswordPage.tsx` | `/forgotPassword` (all three apps): renders `ForgotPasswordForm`, links back to login |
| `packages/ui/src/pages/ResetPasswordPage.tsx` | `/resetPassword` (all three apps; the email link lands on the app that asked): reads `?token=` or `?error=` and renders `ResetPasswordForm`, linking on with `navigateToLogin` / `navigateToForgotPassword` |
| `packages/ui/src/pages/TwoFactorPage.tsx` | `/twoFactor`: enrollment and verification (see Two-factor above) |
| `packages/ui/src/pages/AuthCallbackPage.tsx` | OAuth callback (`/auth/callback` in all three apps), inside `AuthPageShell` while it exchanges the one-time token |
| `packages/ui/src/components/auth/LoginForm.tsx` | the sign-up link shows only when `onSignUpClick` is set |
| `packages/ui/src/components/auth/EmailVerificationCard.tsx` | the card `LoginForm` ("Verify your email") and `SignUpForm` ("Check your email") show on `verification-pending`, with a button that asks for a new link |
| `packages/ui/src/components/auth/SignUpForm.tsx` | email and provider sign-up |
| `packages/ui/src/components/auth/ForgotPasswordForm.tsx` | calls `auth.requestPasswordReset` and always shows the same "check your email" notice, so the page never says whether an account exists |
| `packages/ui/src/components/auth/ResetPasswordForm.tsx` | calls `auth.resetPassword` (`{ status: 'passwordReset' | 'linkInvalid' }`); a missing token or `INVALID_TOKEN` shows the invalid-link notice with a way to request a new one |

The pages share `AuthPageShell` (the gradient background and app-name heading); every card on them is an `AuthCard` (the one card frame for login, sign-up, forgot and reset password and two-factor verification); the forms share the `FormErrorAlert` primitive (a `role="alert"` box, also used by the security settings cards), `NewPasswordFields` (the new and confirm `PasswordInput` pair, shared with Change password; both forms call `assertNewPasswordsMatch`, which throws, and show the error like any other) and `AuthNoticeCard` (an `AuthCard` with one action, for the success and invalid-link notices). The `lib/auth` functions turn a BetterAuth error into a thrown `Error` with `throwBetterAuthError`.

App routes only mount them:

```typescript
// apps/web/app/routes/_public/login.tsx
export const Route = createFileRoute('/_public/login')({
  beforeLoad: (ctx) => redirectAuthenticatedUserAwayFromPublicPage(ctx),
  component: () => <LoginPage />,
});
```

**LoginForm / SignUpForm behavior:**
- Fetch providers with `useAuthProviders()`; render a "Continue with {name}" button per enabled provider, then the email form.
- Provider icons are Iconify slugs (`simple-icons:google`, `simple-icons:github`, `lucide:shield`, fallback `lucide:key`).
- Sign-in errors go through `describeError` and show inline and as a toast; provider-load errors show inline only.
- A provider-load failure shows "Unable to load authentication providers. You can still log in with email and password." and keeps the email form.
- `LoginForm` reads `?error=` (set by the callback page on failure) into its initial error.
- On success: `redirectAfterLogin(useAppStore.getState, search.redirectTo)`.
- OAuth click stores `redirectTo` in `localStorage.authRedirectTo` before leaving the page.
- On `verification-pending`, both forms show `EmailVerificationCard`, which offers login and a manual verification request. Duplicate signup can return the same response without sending a message. Both signup and resend set the verification callback to this app’s login page with a safe internal `redirectTo` path and `from=verificationLink`, so `LoginForm` can say that the address is verified, or that the link no longer works. Query parameters and fragments from the original destination stay out of the email.

Also exported from `@template/ui/components/auth` but not used by the forms: `AuthDivider`, `SocialAuthButton`. `requestPasswordReset` passes the reset page URL (the current origin + `RESET_PASSWORD_PATH`, BetterAuth's `redirectTo`), so BetterAuth's emailed link returns to the app that asked ([AUTH.md](../AUTH.md)). `SignInCredentials` / `SignUpCredentials` live in `packages/ui/src/types/auth.ts`.

---

## useAuthProviders

**Location:** `packages/ui/src/hooks/useAuthProviders.ts`

```typescript
const { providers, isLoading, error } = useAuthProviders();
```

- `?org=<id>` in the URL → `organizationReadAuthProvider` (platform + that org's providers).
- Otherwise → `authProviderReadMany` (platform providers from `apps/api/src/lib/auth/platformProviders.ts`).
- Only the active query is enabled; both retry twice.
- Returns every provider; callers filter on `enabled` (the forms do).

---

## OAuth Callback

**Location:** `packages/ui/src/pages/AuthCallbackPage.tsx`, mounted by `apps/{web,admin,superadmin}/app/routes/_public/auth.callback.tsx`.

1. Read `ott` from the URL fragment, then strip the fragment with `history.replaceState`.
2. `auth.completeOAuthSignIn(ott)` → `signInWithOneTimeToken` (`client.oneTimeToken.verify`) → `storeJwtHandoff(data)` (the API has already deleted the handshake session), then, as `signIn` does, clears authenticated queries, hydrates `/me` and syncs the websocket once 2FA is satisfied.
3. Navigate to `localStorage.authRedirectTo` (then remove it) or `/dashboard`.
4. On failure: log, then navigate to `/login?error=<message>`.

A `useRef` guard runs the exchange once; the token is single-use and StrictMode runs effects twice.

---

## Guards

**Location:** `packages/ui/src/guards/authGuard.ts` (`createAuthGuards`), instances in `packages/ui/src/guards/appGuards.ts`.

```typescript
import { redirectToLoginUnlessAuthenticated, redirectAuthenticatedUserAwayFromPublicPage } from '@template/ui/guards';

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: (ctx) => redirectToLoginUnlessAuthenticated(ctx),
  component: AuthenticatedLayout,
});
```

| Guard | Behavior |
|-------|----------|
| `redirectToLoginUnlessAuthenticated` | `auth.initialize()`; if not authenticated, redirect to `/login?redirectTo=<path+search+hash>` carrying `org`, `space`, `spoof`, `flow`; if `twoFactorAction` is set (and not on `/twoFactor`), redirect to `/twoFactor` with the same params |
| `redirectUnlessTwoFactorRequired` | `auth.initialize()`; if not authenticated, redirect to `/login`; if neither `twoFactorAction` nor `mode=reverify`, redirect to `?redirectTo` or `/dashboard` |
| `redirectAuthenticatedUserAwayFromPublicPage` | `auth.initialize()` (swallowing initialization errors); if authenticated, redirect to `/twoFactor` when `twoFactorAction` is set, otherwise to `?redirectTo` or `/dashboard` |

---

## Auth Slice

**Location:** `packages/ui/src/store/slices/auth.ts`, type in `packages/ui/src/store/types/auth.ts`. Full slice reference: [ZUSTAND.md](../ZUSTAND.md).

| Member | Behavior |
|--------|----------|
| `initialize()` | Once per load: if a token exists, `fetchAndHydrateMe` + websocket auth. On a session-refused error (`isSessionRefusedError`), logs out and sets `isInitialized`; other errors rethrow without logging out or setting `isInitialized` |
| `signIn(method)` | Calls `lib/auth/signIn`; for non-OAuth methods hydrates `/me` and authenticates the websocket |
| `signUp(method)` | Calls `lib/auth/signUp`; hydrates on `authenticated`, clears local auth on `verification-pending`; returns the result |
| `sendVerificationEmail(email)` | Requests a link through Better Auth. Verified and unknown addresses return success without sending. |
| `refreshMe()` | Re-hydrate `/me` |
| `applyUpgradedJwt(jwt, clearTwoFactorAction?)` | Stores a new JWT via `storeJwtHandoff`, clears `twoFactorAction` when `clearTwoFactorAction` is true (default), and syncs websocket auth (used by `ChangePasswordCard` after `lib/auth/changePassword` when not spoofing, and by `TwoFactorPage` after verification) |
| `setSpoof(email \| null)` | Sets `spoofUserEmail`, re-hydrates `/me` (sent as `x-spoof-user-email`), spoofs/unspoofs the websocket |
| `logout()` | Signs out of this browser: clears the JWT, user, permissions, websocket identity and tenant (→ public) and navigates to `/login`. No server call: the API keeps no session to end. Ending every JWT on every device is `POST /api/v1/me/rotateJwts` ([AUTH.md → Revocation and sign-out](../AUTH.md#revocation-and-sign-out)) |
| `setStrategy(strategy)` | `{ type: 'login' }` or `{ type: 'embed', parentOrigin? }`; sets `isEmbedded` |

State: `user`, `organizations`, `spaces`, `spaceUsers` (dicts by id / spaceId), `spoofUserEmail`, `spoofingUserEmail` (from the `x-spoofing-user-email` response header), `isAuthenticated`, `isInitialized`, `strategy`, `client`.

Logout from a component:

```typescript
const logout = useAppStore((state) => state.auth.logout);
await logout();
```

---

## Change Password

`ChangePasswordCard` (`packages/ui/src/components/settings/ChangePasswordCard.tsx`) sits on the personal Profile page (`UserProfilePage`). Current, new and confirm fields; a confirmation that does not match is refused without a call; the button is disabled while a change is in flight, so a double submit can't race two changes; length limits come from `passwordLength` (`@template/shared/auth/passwordLength`), the API's own; the API's message shows in an alert (`Invalid password`, `Credential account not found` for a Google-only account), and a 422's `fieldErrors` through `formatFieldErrors`, and success says every other device is signed out. No cookie and no BetterAuth client are involved; the session BetterAuth needs lives and dies inside the API ([AUTH.md → withThrowawaySession](../AUTH.md#account-changes-through-betterauth-withthrowawaysession)).

---

## Navigation Helpers

**Location:** `packages/ui/src/lib/routeRedirect.ts`, store `navigation.navigateKeepingSearchParams`.

```typescript
navigateKeepingSearchParams(to, 'context');  // keep org/space (+ spoof, flow)
navigateKeepingSearchParams(to, 'spoof');    // keep spoof (+ flow) only
navigateKeepingSearchParams(to, 'all');      // keep every current search param

navigateToLogin(currentAppStore, carryRedirectTo?);
navigateToSignUp(currentAppStore, carryRedirectTo?);
navigateToForgotPassword(currentAppStore, carryRedirectTo?);
redirectPreservingContext(beforeLoadCtx, to);  // throw a redirect keeping org/space/spoof/flow
```

`navigateToLogin` / `navigateToSignUp` / `navigateToForgotPassword` either carry `redirectTo` from one auth page to the next (`carryRedirectTo`; org, space, spoof and flow come along through the `'context'` policy, and a page's own params such as the reset link's `token` or `error` never do, so a used token never lands in another URL) or set `?redirectTo=<current path>`. Login ↔ signup links pass `carryRedirectTo: true`, so `redirectTo` survives the switch:

1. `/settings` while logged out → guard redirects to `/login?redirectTo=/settings`.
2. "Sign Up" → `/signup?redirectTo=/settings`.
3. After an authenticated sign-up → `/settings`.

---

## Security

- **CSRF / OAuth state:** BetterAuth validates state and nonce; trusted origins come from the API's CORS allow-list (`allowedCorsOrigins`).
- **Spoofing** is superadmin-only on the API; the UserMenu hides spoof controls unless the user is superadmin or already spoofing, and the superadmin app hides them entirely.
- **Token storage** is localStorage (readable by any script on the origin), not an HTTP-only cookie.

**Environment:**

```env
# API
BETTER_AUTH_SECRET=<random-secret>
GOOGLE_CLIENT_ID=<id>
GOOGLE_CLIENT_SECRET=<secret>
GITHUB_CLIENT_ID=<id>          # listed by platformProviders.ts when set
GITHUB_CLIENT_SECRET=<secret>

# Frontends
VITE_API_URL=http://localhost:<api port>   # locally: the registry api port, written by setup / worktree:create
```

---

## Testing

- `packages/ui/src/store/slices/auth.test.tsx` — auth slice, `LoginForm`, and `SignUpForm`.
- `packages/ui/src/components/auth/{ForgotPasswordForm,ResetPasswordForm}.test.tsx` — the request notice, the mismatch refusal, the invalid-link notice. There are no LoginForm/LoginPage tests.

```bash
cd packages/ui && bun run test
```

---

## Key Files

- `packages/ui/src/lib/auth/` — `signIn.ts`, `signUp.ts`, `requestPasswordReset.ts`, `resetPassword.ts`, `changePassword.ts`, `twoFactor.ts`, `storeJwtHandoff.ts`, `token.ts`, `fetchAndHydrateMe.ts`, `types.ts`
- `packages/ui/src/hooks/useAuthProviders.ts`
- `packages/ui/src/hooks/useAuthStrategy/` — embed strategy context (`AuthStrategyProvider`, `useAuthStrategy`)
- `packages/ui/src/pages/{LoginPage,SignUpPage,ForgotPasswordPage,ResetPasswordPage,TwoFactorPage,AuthCallbackPage}.tsx`
- `packages/ui/src/components/auth/` — `LoginForm`, `SignUpForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `TotpEnrollForm`, `TwoFactorVerifyForm`, `AuthPageShell`, `AuthCard`, `NewPasswordFields`, `AuthNoticeCard`, `AuthDivider`, `SocialAuthButton`
- `packages/ui/src/guards/{authGuard,appGuards}.ts`
- `packages/ui/src/store/slices/auth.ts`, `packages/ui/src/store/types/auth.ts`
- `packages/ui/src/lib/routeRedirect.ts`, `packages/ui/src/lib/searchParams.ts`
