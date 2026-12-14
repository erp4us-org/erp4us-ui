# Keycloak login theme — running provider evidence

Captures of `keycloak-theme/erp4us` in a disposable Keycloak with synthetic
users; no real realm, account or credential was used. Design references:
[sign-in proposal](../../design/references/keycloak-sign-in.svg) and
[handoff](../../design/keycloak-theme-handoff.md).

## Setup

- Image `ghcr.io/erp4us-org/preview-keycloak@sha256:0c3228b94be8606029b13584b1ac0c1d860b2fc6118ffb7eea6bafb601430370`
  (Keycloak 26.8.2, source `e514445f9dcdabc5bdcf67cab56c1e49655de067`, the
  same version as Platform's pin), `start-dev` on `127.0.0.1:18080`,
  768 MiB memory limit, `--cap-drop ALL`, theme and example child theme
  mounted read-only, removed after the run.
- Realms imported from generated JSON with a random password: `erp4us-theme`
  (defaults), `erp4us-branded` (realm attributes `Nordwerk Fertigung GmbH`,
  `blue`), `erp4us-child` (example child theme: logo, `indigo`) and
  `erp4us-hostile` (markup in the name, invalid accent and logo path).
  Internationalization `en`/`de`, reset password allowed, public S256 client.
  Users carry the `UPDATE_PASSWORD`, `UPDATE_PROFILE`, `VERIFY_EMAIL` and
  `CONFIGURE_TOTP` required actions. Mail went to a local sink that
  discarded it.
- Chromium 159 via Playwright 1.65.1, axe-core 4.14 (WCAG 2.0–2.2 A/AA tags),
  desktop 1440 × 900, phone 390 × 844 (full page).

## Results

- 50 captured states: 0 axe violations, no horizontal overflow, no request to
  another origin.
- Wrong password, password mismatch, missing profile field and wrong OTP code:
  the field has `aria-invalid="true"` and `aria-describedby` pointing to its
  error text.
- Successful sign-in and completed OTP setup returned to the client callback
  with a code and the original `state`.
- Reset request: neutral notice, no hint whether the account exists.
- Branding: realm attributes, a child theme and environment variables applied
  in that precedence; markup in the name rendered as text, cut at 64
  characters; invalid accent and logo fell back to the defaults.
- Keyboard: username → password → show password → forgot password → sign in,
  each with a visible focus ring; the language selector precedes the form.
- Not covered: the Workspace callback, screen readers, real mail delivery,
  passkeys and identity providers.

## Captures

Each page is captured in four combinations so that every page appears on
desktop and phone, in light and dark, and in English and German.

| Page | Desktop · light · EN | Desktop · dark · DE | Phone · light · DE | Phone · dark · EN |
| --- | --- | --- | --- | --- |
| Sign-in | [view](login--desktop-light-en.webp) | [view](login--desktop-dark-de.webp) | [view](login--mobile-light-de.webp) | [view](login--mobile-dark-en.webp) |
| Wrong password | [view](login-error--desktop-light-en.webp) | [view](login-error--desktop-dark-de.webp) | [view](login-error--mobile-light-de.webp) | [view](login-error--mobile-dark-en.webp) |
| Forgot password | [view](reset-password--desktop-light-en.webp) | [view](reset-password--desktop-dark-de.webp) | [view](reset-password--mobile-light-de.webp) | [view](reset-password--mobile-dark-en.webp) |
| Update password (required action) | [view](update-password--desktop-light-en.webp) | [view](update-password--desktop-dark-de.webp) | [view](update-password--mobile-light-de.webp) | [view](update-password--mobile-dark-en.webp) |
| Update profile (required action) | [view](update-profile--desktop-light-en.webp) | [view](update-profile--desktop-dark-de.webp) | [view](update-profile--mobile-light-de.webp) | [view](update-profile--mobile-dark-en.webp) |
| Error page (unregistered redirect URI) | [view](error--desktop-light-en.webp) | [view](error--desktop-dark-de.webp) | [view](error--mobile-light-de.webp) | [view](error--mobile-dark-en.webp) |

| Further state | Capture |
| --- | --- |
| Keyboard focus on **Sign in** | [desktop · light · EN](login-keyboard-focus--desktop-light-en.webp) |
| Reset requested (success notice) | [desktop · light · EN](reset-submitted--desktop-light-en.webp) |
| Password mismatch | [desktop · light · EN](update-password-error--desktop-light-en.webp) |
| Missing profile field | [phone · dark · EN](update-profile-error--mobile-dark-en.webp) |
| Verify email | [phone · dark · EN](verify-email--mobile-dark-en.webp) |
| OTP setup | [desktop · light · EN](otp-config--desktop-light-en.webp) |
| OTP sign-in, wrong code | [phone · dark · EN](otp-login-error--mobile-dark-en.webp) |
| Page expired | [desktop · light · EN](page-expired--desktop-light-en.webp) |
| Sign-out confirmation | [phone · dark · EN](logout-confirm--mobile-dark-en.webp) |
| Signed out (information page) | [desktop · light · EN](logged-out-info--desktop-light-en.webp) |
| Realm attributes: name and `blue` | [desktop · light · EN](branded-realm-attributes--desktop-light-en.webp) · [phone · dark · EN](branded-realm-attributes--mobile-dark-en.webp) |
| Child theme: logo, name and `indigo` | [desktop · light · EN](branded-child-theme--desktop-light-en.webp) · [phone · dark · EN](branded-child-theme--mobile-dark-en.webp) |
| Invalid branding values | [desktop · light · EN](hostile-branding--desktop-light-en.webp) |

## Compared with the proposal

The running theme follows the proposal's split layout, brand panel,
illustration and single-column phone layout. Deviations: the language
selector sits in the frame's top corner so that long titles keep the full
width; the brand panel adds a short claim; field errors appear below the
affected field as Keycloak renders them.
