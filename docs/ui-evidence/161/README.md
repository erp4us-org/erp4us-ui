# Workspace screenshots for the website

Captured on **2026-12-09 UTC** from Angular Workspace main
[`c36a80fd72e1a68404f078833dd2d56266bc8189`](https://github.com/erp4us-org/erp4us-ui/commit/c36a80fd72e1a68404f078833dd2d56266bc8189).
This was the latest main revision with both
[UI CI](https://github.com/erp4us-org/erp4us-ui/actions/runs/48325177713/attempts/1)
and [pinned backend compatibility](https://github.com/erp4us-org/erp4us-ui/actions/runs/48325177720/attempts/1)
passing at selection. The newer `1ad8ee70` had a partner-search fixture failure
in both [standalone CI](https://github.com/erp4us-org/erp4us-ui/actions/runs/48348438374/job/148461941748)
and [static-runtime verification](https://github.com/erp4us-org/erp4us-ui/actions/runs/48348438375/job/148462681744).
These images do not show the newer server-side partner search.

**Suggested label for every image:** “Workspace development preview · synthetic
browser fixture · c36a80fd”. These are PNGs of the real Angular app running on a
loopback development server. Playwright supplies the session and business
responses. **Capture runtime pin:** Angular source commit above and its locked
dependencies, Node `24.22.3`, Playwright `1.65.1`, headless Chromium
`159.0.8154.6`, Debian 13 (Linux x64). No backend or identity image was used in
the capture. The separate main compatibility evidence uses backend
`ca5dd67427c47979666f21918966fcad0c78661d`; it does not make these screenshots
joined HTTPS/OIDC evidence. They do not represent the live Alpha.2 deployment.

| PNG | Scenario and suggested alt text | Viewport | Synthetic role in the selected scope |
| --- | --- | --- | --- |
| [global-search.png](global-search.png) | One Workspace search field with `Find article NM-1000` and a matching Article link below it. | 1440 × 900 | Workspace buyer fixture: Article read, manual draft write and purchase order read |
| [partner-profile.png](partner-profile.png) | Business partner profile for Synthetic Customer 026, showing code C-026, customer role and revision 1. | 1440 × 900 | Business partner reader (`master-data.partner.read`) |
| [purchase-draft-review.png](purchase-draft-review.png) | Purchase draft review for 20 input sockets, with supplier and unit price unresolved and a separate Save draft action. Captured before saving. | 1440 × 900 | Buyer fixture: Article read and manual draft read/write |
| [mobile-workspace.png](mobile-workspace.png) | Narrow Workspace with the NovaMotion scope selected and `Find article NM-1000` ready to submit from the focused Continue button. | 390 × 844 | Same scoped Workspace buyer fixture as global search |

All four use the English UI, browser locale `en-US`, light theme, comfortable
density, UTC and device scale factor 1. The audit records full pages, so image
height can exceed the viewport. The fixtures use synthetic records and
non-administrative grants; no access form, credential or personal data is
included. The [older visual inventory](https://github.com/erp4us-org/erp4us-ui/issues/31)
and [walkthrough recordings](../../demo-recordings/) remain historical evidence.

## Reproduce the capture

Use the qualified main commit above in a disposable checkout. Apply only the
two-file audit diff from [UI PR #164](https://github.com/erp4us-org/erp4us-ui/pull/164/files)
(`playwright.ui-audit.config.ts`, `tests/partners.spec.ts`); leave Angular
source and package inputs at the main commit. With the pinned Node version,
run `npm ci` and `npx playwright install --with-deps chromium` in a browser-ready
Linux environment, then:

```sh
ERP4US_PLAYWRIGHT_FIXTURE_PORT=14219 npx playwright test \
  --config playwright.ui-audit.config.ts --output "$TMPDIR/161-audit" \
  --project desktop-light --project mobile-light \
  --grep 'the mobile global input opens|open the scoped profile by keyboard|review by keyboard, retry the same save'
```

Use `search-from-global-prompt.png`, `partner-profile.png` and
`procurement-draft-review.png` from `desktop-light`, and
`workspace-global-prompt.png` from `mobile-light`.
The helper writes a JSON sidecar for each frame with the source, route,
viewport, browser and scenario. The capture sandbox needed its Chromium
libraries in a temporary sysroot and local launch flags `--disable-gpu`,
`--no-zygote`, and `--single-process` to stay within its process limit; run
one scenario per invocation if the browser cannot be reused. The Pages
coordinator can import the four reviewed PNGs into
[Pages PR #35](https://github.com/erp4us-org/erp4us-org.github.io/pull/35) with
the scope label above.
