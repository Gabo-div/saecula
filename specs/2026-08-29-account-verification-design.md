# Account verification & password recovery — Design

Date: 2026-08-29
Status: Approved for implementation planning

## Goal

Auth is currently register/login only (`internal/auth`, stateless JWT). Add
mandatory email verification (part of onboarding, not a nag) and self-service
password reset, with a shared code-delivery mechanism for both.

## Decisions (locked)

- **Email provider:** Resend, plain `net/http` REST calls — no SDK dependency.
- **Code delivery:** 6-digit numeric code (not a deep link), 15 min TTL, 60s
  resend cooldown, max 5 failed confirm attempts per code.
- **Verification is mandatory in onboarding:** `Register` no longer returns a
  session token. The account exists but is unusable until the code is
  confirmed; `Login` also rejects unverified accounts. Confirming the code is
  the only way to get a token for a brand-new account.
- **Password reset invalidates sessions:** `users.password_changed_at` +
  a DB lookup in the auth middleware (see below), accepting one extra query
  per authenticated request.
- **Interrupted verification (user leaves mid-flow):** no special state to
  persist. There is no token to revoke because none was ever issued. Reopening
  the app and attempting `Login` returns `403 email not verified`, which
  routes the user back to the verify screen; `verify/request` works from just
  an email, so a fresh code is always obtainable. No cleanup job for
  permanently-abandoned unverified accounts — not a cost or security problem
  worth solving in v1.

## Data model

New migration `libs/db/migrations/013_email_verification.sql` (goose-style
numbered SQL, applied by `schemadb.Migrate` — matches existing migrations):

```sql
-- +goose Up
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS password_changed_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS auth_codes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
  code_hash     TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  consumed_at   TIMESTAMPTZ,
  attempts      INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_codes_user_purpose_idx
  ON auth_codes (user_id, purpose, created_at DESC);
```

- One logical "active code" per `(user_id, purpose)`: the most recent
  unconsumed, unexpired row. Requesting a new code just inserts a new row;
  old rows are left alone (harmless, no unique constraint needed) and are
  naturally superseded because lookups always take the latest by
  `created_at DESC`.
- `code_hash` is sha256 of the 6-digit code. Not bcrypt: the code space is
  already small (10^6) and the real defense is the attempts cap + short TTL,
  not hash cost.
- `attempts` increments on each failed confirm; at 5 the code is dead and
  `verify/request` / `password/forgot` must be called again for a new one.

## Backend

### `internal/mailer` (new package)

```go
type Mailer interface {
    Send(ctx context.Context, to, subject, body string) error
}
```

- `ResendMailer`: POSTs to Resend's HTTP API with `net/http`, no new Go
  dependency. Config: `RESEND_API_KEY`, `EMAIL_FROM` (both required in
  production; in dev, a missing key logs the email via `slog.Info` instead of
  sending — same pattern as `GeminiAPIKey` gating chat).

### `internal/auth` additions

- `CodeRepository` (extends the existing pgx-backed pattern in
  `repository.go`):
  - `CreateCode(ctx, userID, purpose, codeHash string, expiresAt time.Time) error`
  - `ActiveCode(ctx, userID, purpose) (*Code, error)` — latest unconsumed,
    unexpired row; used for both the resend-cooldown check and confirm.
  - `ConsumeCode(ctx, userID, purpose, code string) error` — hashes the
    input, compares to the active code, checks expiry/attempts, and on
    success sets `consumed_at` in the same statement (no separate
    read-then-write race: single `UPDATE ... WHERE ... RETURNING`).
  - `MarkEmailVerified(ctx, userID) error`
  - `UpdatePassword(ctx, userID, passwordHash string) error` — also bumps
    `password_changed_at = now()`.
- `UserRepository` gains `PasswordChangedAt(ctx, userID) (time.Time, error)`
  for the middleware check, and `ByEmail`/`Create` results start carrying
  `EmailVerified`.
- Code generation: `crypto/rand`, 6 digits, left-padded.

### Session revocation (`jwt.go`)

`Middleware` currently only needs a `TokenValidator`. Add a second
collaborator:

```go
type PasswordChangeChecker interface {
    PasswordChangedAt(ctx context.Context, userID string) (time.Time, error)
}
```

After `Validate` succeeds, look up `PasswordChangedAt` and reject
(`401 invalid or expired token`) if it is after the claims' `IssuedAt`. This
is the one extra DB call per authenticated request the locked decision
accepted; a bad lookup fails closed (401), matching existing error handling
in the same function.

### Endpoints (`internal/auth`, mounted under `/auth`, same `Routes()`)

- `POST /auth/register` — unchanged validation, but on success: creates the
  user (`email_verified = false`), generates + emails a verify code, and
  returns `201 { user }` — **no token**.
- `POST /auth/verify/request` `{ email }` — always `200` (generic, no
  enumeration), generates a new verify code and emails it unless the account
  is already verified or the last code is under the 60s cooldown (`429`).
- `POST /auth/verify/confirm` `{ email, code }` — validates the code,
  `MarkEmailVerified`, issues a token (`200`, same `authResponse` shape as
  today). This is the actual first login for a new account.
- `POST /auth/login` — unchanged credential check, but if
  `!user.EmailVerified` return `403 { "error": "email not verified" }`
  instead of issuing a token.
- `POST /auth/password/forgot` `{ email }` — always `200` regardless of
  whether the account exists (no enumeration); generates + emails a reset
  code if it does.
- `POST /auth/password/reset` `{ email, code, new_password }` — validates
  the code, hashes the new password, `UpdatePassword` (bumps
  `password_changed_at`, which invalidates every outstanding token). No
  auto-login; the client re-authenticates with `/auth/login`.

## Contracts (`packages/contracts/src/index.ts`)

```ts
export interface User {
  id: string;
  email: string;
  email_verified: boolean;
}

export interface RegisterResponse {
  user: User;
}

export interface VerifyConfirmRequest {
  email: string;
  code: string;
}

export interface PasswordResetRequest {
  email: string;
  code: string;
  new_password: string;
}
```

`AuthResponse` is unchanged (still returned by login and verify/confirm).

## Mobile

- `src/api/client.ts`: `register`, `requestVerifyCode`, `confirmVerifyCode`,
  `forgotPassword`, `resetPassword` wrappers; `login` gains a branch for the
  `403 email not verified` response.
- `src/store/authStore.ts`: unchanged shape; `setSession` is only called from
  `verify/confirm` and `login` now, not `register`.
- **Verify-code screen**: shown right after register, and reached whenever
  `login` returns `403 email not verified` (prefilled email). Code input +
  resend button (disabled during the 60s cooldown, using the `429` response
  to re-arm if the client's local timer and the server's disagree).
- **Forgot-password screen** → email entry → code + new-password screen,
  mirroring the verify flow's two-step shape.
- **Optional (nice-to-have, not required for correctness):** stash "pending
  verification for `<email>`" in `AsyncStorage` right after register so a
  reopened app goes straight to the verify screen instead of first failing a
  login. Skippable — the login-403 path already gets the user there.

## Error handling

- Every code-related failure (expired, wrong, exhausted attempts) is a
  generic `400 invalid or expired code` — never distinguishes "wrong code"
  from "expired" from "too many attempts", to avoid leaking state to a
  possible attacker guessing codes.
- `verify/request` and `password/forgot` never leak whether an email exists
  or is already verified — always `200`, except the cooldown `429`.
- Middleware DB lookup failure fails closed (`401`), consistent with its
  existing error handling.

## Testing

- Go unit tests for `CodeRepository`: create/consume happy path, expired
  code rejected, wrong code increments attempts, 5th failed attempt kills the
  code, cooldown blocks a resend within 60s.
- Go unit tests for the middleware's password-change check: token issued
  before `password_changed_at` is rejected, token issued after is accepted.
- `integration_test.go`: `TestMain` wires a `CapturingMailer` test double
  (records the last `(to, body)` it was asked to send; the code is never
  persisted in plaintext, only its hash, so the test recovers it from the
  outgoing email body via a regexp) in place of `ResendMailer`. The shared
  `authToken(t)` helper changes to register, pull the code out of the
  captured email, call `verify/confirm`, and return that token. Every other
  test file that calls `authToken(t)` needs no changes.
- New integration cases: register → login before verifying → `403`; register
  → verify → login → `200`; forgot → reset → old token rejected, new login
  works.

## Out of scope (v1)

- Deep-link code delivery (roadmap's other option) — 6-digit code chosen
  instead.
- Rate-limiting by IP (only per-account cooldown for now).
- Cleanup job for abandoned unverified accounts.
- Changing email address (only password reset + initial verification).
