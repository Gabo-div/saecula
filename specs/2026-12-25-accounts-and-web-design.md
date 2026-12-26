# Accounts, feedback and the new web

Status: approved 2026-12-25.

## Why

The beta goes to people we do not know. They need an easy way in, a way out that
takes their data with them, a place to read what we do with that data, and a way
to tell us what is broken. The web was a few reader pages in a different style;
it becomes a full app of its own with the same features and look as the phone.

## Google sign-in

- The client gets an ID token from Google and sends it to `POST /auth/google`,
  which answers like `/auth/login`.
- One setting, `GOOGLE_CLIENT_ID` (the *web* client), is the only audience we
  accept: Android asks for its token with that same id. Without it the endpoint
  answers 503, the phone hides the button and the web shows it disabled.
- An account is found by the Google account id (`users.google_sub`) and only then
  by email. Linking by email has three guards:
  - an account that never proved its email loses its password when Google proves
    it, so nobody can wait inside an account opened with another person's address;
  - Google only vouches for an address it hosts (Gmail or a Workspace domain).
    For any other one, an account that already has a password keeps asking for it;
  - an account already tied to another Google account is never re-tied.
- An empty `password_hash` means "no password". Login refuses it; "I forgot my
  password" is how such a user sets one.

## Deleting an account

- `GET /api/account` says how the user signs in; `DELETE /api/account` asks for
  the password or a fresh Google token again, because it cannot be undone.
- Every user table cascades from `users`, so one delete removes everything. A
  token of a deleted user answers 401.
- Google Play also asks for a web address that works without the app: that is
  `/eliminar-cuenta`.

## Feedback, reviews and crashes

- `POST /api/feedback` stores the text with the platform and version. Admins read
  it at `/admin/comentarios`. It is deleted with the account.
- The phone asks for a Play review once, after a streak milestone, and has a row
  in the settings that opens the store page.
- Crashes: only what Google Play collects. The app has no error boundary on
  purpose: a caught error would never reach the Play console.

## The web

- Its own Next.js app in plain CSS. It shares data and pure logic with the phone,
  never components. The phone app no longer targets the browser.
- Same tokens, fonts and icons as the phone; three modes and five accents.
- Wide screens: a rail on the left and content beside it. The image of the day is
  always on the home page. Narrow screens: a floating bar at the bottom.
- Texts stay behind the login (rights). Public pages: the landing, the login,
  `/privacidad`, `/eliminar-cuenta` and `/descargar`, which says that the app is not on
  Google Play yet and has to change on the day it is. The landing shows short pieces of them: eight
  numbers of the Catechism, and what can be read in the screenshots.
- The login and the welcome share one scene: Ignis at the top of a card, in front of
  a fire that burns higher or lower with each step. It is dark in every theme, and it
  carries on the fire that closes the landing.
- `/bienvenida` tells the same five steps as the phone. The phone shows them before the
  login; the web after it, because the landing has already introduced the app. It comes
  once: the answer that signs in carries `first_sign_in` the first time.
- `/admin` stays as it was, in the new colours.
- Not on the web: push notifications.

## Privacy policy

The responsible party is named as "Saecula" with `soporte@saecula.app`. Known
limit: for users in the EU, article 13 of the GDPR asks for the identity of the
person or company behind it.
