# Keycloak login theme — handoff for Platform

**Status:** candidate for review in the UI repository. It is not mounted or
selected in any provider. Platform owns packaging, the rehearsal and the
recipe; the identity image and realm owners decide adoption
([UI #152](https://github.com/erp4us-org/erp4us-ui/issues/152),
[Platform #41](https://github.com/erp4us-org/erp4us-platform/issues/41),
[central #191](https://github.com/erp4us-org/erp4us/issues/191)).

## What exists and how this builds on it

Platform's [`erp4us-v1`](https://github.com/erp4us-org/erp4us-platform/tree/61e6cb544c684e6495cf882ace62f1bdb948a0ac/infrastructure/keycloak)
is a CSS-only child of `keycloak.v2`: the ERP4US symbol, a decorative network
image on wide screens and an `erp4us` title. Its rehearsal
(`tests/integration/keycloak-theme.sh`) builds the pinned Keycloak 26.8.2
source image and bind-mounts the theme read-only into a disposable realm.

`erp4us` keeps that approach (same parent, native page templates, read-only
folder mount, the same symbol) and adds:

- Workspace tokens from `public/brand/tokens.css`, Inter and JetBrains Mono,
  light and dark;
- a split frame with brand panel and original illustration on large screens,
  and a compact full-width layout on phones;
- consistent inputs, buttons, links, focus rings and error/warning/success/info
  feedback for all native pages;
- installation branding from allowlisted settings;
- ERP4US wording in English and German and a sign-in hint;
- accessibility fixes for upstream issues found in the rehearsal (below).

`erp4us-v1` can stay installed next to it as the rollback target.

## Files

| Path under `keycloak-theme/erp4us/login/` | Origin | Purpose |
| --- | --- | --- |
| `theme.properties` | new | Parent, styles, locales, branding defaults. |
| `template.ftl` | Keycloak 26.8.2 `keycloak.v2/login/template.ftl` (sha256 `6221a317…5b37`) | Brand frame instead of `realm.displayNameHtml`, `data-erp-accent`, sign-in description, SVG favicon, `role` on page feedback, label for the attempted username. Changes are marked `ERP4US`. |
| `field.ftl` | `keycloak.v2/login/field.ftl` (`0d6afe09…e1de`) | `aria-describedby` from an invalid input to its error. |
| `user-profile-commons.ftl` | `keycloak.v2/login/user-profile-commons.ftl` (`d6ec4de6…6500`) | The same association for profile fields; error state on the wrapper. |
| `login-config-totp.ftl` | `keycloak.v2/login/login-config-totp.ftl` (`182a0e44…be1d`) | Labels point to `totp` and `userLabel` instead of `form-vertical-name`; error association. |
| `login-page-expired.ftl` | `base/login/login-page-expired.ftl` (`df4e9795…078c`) | The same restart and continue URLs as two labelled actions. |
| `footer.ftl` | replaces the empty `keycloak.v2` footer hook | Help hint on the first sign-in step. |
| `erp4us-brand.ftl` | new | Branding settings, allowlists, brand panel and inline illustration. |
| `messages/messages_{en,de}.properties` | new | ERP4US wording; all other keys stay Keycloak's. |
| `resources/css/erp4us.css` | new | Tokens, accents, layout and component styles. |
| `resources/img/erp4us-symbol.svg`, `favicon.svg` | copies of `public/brand/symbol.svg` and `favicon.svg` at UI `22dd1d3c` (unchanged since `dc079c44`); identical to `erp4us-v1/…/erp4us-symbol.svg` | Logo and favicon. |
| `resources/fonts/*.woff2`, `LICENSE-*.txt` | `@fontsource/inter` 5.3.0 (latin 400/600/700) and `@fontsource/jetbrains-mono` 5.3.0 (latin 400), the Workspace's own subsets; SIL OFL 1.1 | Self-hosted fonts. |

The illustration is original inline SVG in `erp4us-brand.ftl` (Apache-2.0
like this repository); it takes the accent through `currentColor` and is
`aria-hidden`. The upstream checksums refer to
`org.keycloak.keycloak-themes-26.8.2.jar` (sha256 `b62c7f90…0911647`) from
the image used for the rehearsal.

## Branding settings

Precedence: **realm attribute → child theme property → environment variable
→ built-in default**. Values are trimmed; anything outside the allowlist falls
back to the default. Text is HTML-escaped; there is no CSS, HTML, URL or
script input.

| Key (realm attribute and theme property) | Environment variable | Default | Allowed values |
| --- | --- | --- | --- |
| `erp4usInstallationName` | `ERP4US_LOGIN_INSTALLATION_NAME` | empty (no line shown) | Plain text, whitespace collapsed, cut at 64 characters. |
| `erp4usAccent` | `ERP4US_LOGIN_ACCENT` | `teal` | `teal`, `blue`, `indigo`, `slate`, `plum`; light and dark values each reach at least 5:1 for links, button text and brand-panel text. |
| `erp4usLogo` | `ERP4US_LOGIN_LOGO` | `erp4us` | `erp4us`, `installation-logo.svg`, `installation-logo.png`, `installation-logo.webp` from the active theme's `img/`. |

- **Installation-wide:** set the variables on the Keycloak container.
- **Per realm:** set realm attributes, e.g.
  `kcadm.sh update realms/<realm> -s 'attributes.erp4usAccent=blue'` or the
  `attributes` map of a realm import. The admin console does not list these
  attributes.
- **Logo:** add a small child theme with `parent=erp4us`, the file in
  `login/resources/img/` and `erp4usLogo=<file>` (see
  [`examples/erp4us-example-installation`](../../keycloak-theme/examples/erp4us-example-installation)).
  Keycloak resolves the other resources from the parent. Use a square logo of
  at least 80 × 80 px; it is decorative (`alt=""`) because the product name and
  installation name are text.

Public pages show only these installation or realm settings. They never show a
company, organization or user preference, so a visitor learns nothing about
tenants. The realm `displayName` keeps its use in the page title; the HTML
display name is no longer rendered in the header.

## Packaging and mounting

Use Platform's existing mechanism: copy `keycloak-theme/erp4us/` from a
reviewed UI commit to `infrastructure/keycloak/themes/erp4us/`, record the
source commit, and bind-mount the folder read-only to
`/opt/keycloak/themes/erp4us` (as `tests/integration/keycloak-theme.sh` does
for `erp4us-v1`). A child theme for installation branding is mounted the same
way under its own name. No image rebuild or `kc.sh build` is needed for
folder themes. `start` caches themes; restart Keycloak after replacing files
(`start-dev` does not cache).

## Realm settings

| Setting | Value |
| --- | --- |
| `loginTheme` | `erp4us` (or the installation's child theme) |
| `internationalizationEnabled` | `true` |
| `supportedLocales` | `["en", "de"]`; the theme declares `locales=en,de` |
| `defaultLocale` | owner decision (`en` or `de`) |
| Realm attribute `darkMode` | leave enabled; when disabled the light palette is used |
| SMTP | needed for real recovery and verification mail |

The theme changes no clients, redirect URIs, flows, required actions,
password or OTP policies, session lifetimes, brute-force settings or
registration. Reset password, remember-me and the enabled required actions
appear only when the realm enables them.

## Content Security Policy

All theme resources are served by Keycloak from `/resources/…`: one
stylesheet, four WOFF2 fonts, two SVGs. The illustration is inline SVG
markup; there are no inline `style` attributes, no new scripts and no
external URLs or CDNs. Keycloak's default `frame-src 'self';
frame-ancestors 'self'; object-src 'none';` is unaffected. A stricter policy
needs `font-src 'self'`, `style-src 'self'`, `img-src 'self' data:` (the
native OTP QR code is a data URI) and whatever `script-src` the upstream
template already needs for its inline module scripts and import map. The
rehearsal browser recorded no request to another origin.

## Upgrade notes (Keycloak 26.8.2)

1. Extract the new `org.keycloak.keycloak-themes-<version>.jar` from the
   image and compare it with 26.8.2 for the six derived templates above, e.g.
   `diff <(unzip -p old.jar theme/keycloak.v2/login/template.ftl) <(unzip -p new.jar theme/keycloak.v2/login/template.ftl)`.
2. Re-apply the `ERP4US` changes to the new copies. Drop
   `login-config-totp.ftl` and `user-profile-commons.ftl` once upstream fixes
   the label and error association.
3. The CSS targets PatternFly 5 (`pf-v5-*`) classes and variables of
   `keycloak.v2`. Re-check the layout if the parent moves to another
   PatternFly major or renames properties.
4. Re-run the test checklist in both languages and colour schemes.

## Test checklist

Rehearse with the exact pinned image, a disposable realm and synthetic users,
on loopback only:

- [ ] Sign-in desktop and phone, EN/DE, light/dark; wrong password shows the
      error next to the username with `aria-invalid` and `aria-describedby`;
      successful S256 code redirect with matching `state`.
- [ ] Forgot password → back to sign-in; submitted reset shows the neutral
      success notice (no account enumeration).
- [ ] Required actions that the realm enables: update password (mismatch
      error), update profile (missing field), verify email, OTP setup and OTP
      sign-in with a wrong code.
- [ ] Error page, page expired (restart and continue), sign-out confirmation
      and signed-out information.
- [ ] Language selector, keyboard order and visible focus, axe WCAG 2.2 AA,
      no horizontal scroll at 320 and 390 CSS px, no external requests.
- [ ] Branding: defaults, environment variables, realm attributes, child theme
      logo, invalid values falling back, markup in the name rendered as text.
- [ ] Return to the requested Workspace record through the normal UI callback.

To reuse Platform's harness, point it at `erp4us` and update its theme
assertions: the header text is `erp4us` plus the optional installation name;
`--accent` is `#216f76` light and `#62b5ba` dark (instead of `--erp-primary`);
the illustration is the inline `.erp-brand__art`, shown from 60rem and hidden
on phones; the loaded assets are `erp4us-symbol.svg` and the fonts. The UI
rehearsal behind the [evidence](../ui-evidence/keycloak-theme/README.md)
covered every item except the Workspace callback.

## Rollback

Set `loginTheme` back to the previous value (`erp4us-v1`, or empty for the
Keycloak default) in the admin console, `kcadm.sh` or the realm import. No
reseed, data migration or client change is involved; sessions continue.
Remove the mounted folder only after no realm selects it, then restart.
