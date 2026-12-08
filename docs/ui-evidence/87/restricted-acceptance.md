# First restricted demo: published Workspace acceptance

The demonstrator operator uses this checklist on a disposable, loopback-only
Linux amd64 runtime with synthetic data. Use the existing [role walkthrough](README.md#sign-in-to-the-restricted-preview)
for the sign-in and account-switch steps.

## Before opening the browser

- [ ] Match the loaded images to [Platform #95's immutable intake and readback](https://github.com/erp4us-org/erp4us-platform/blob/09f7843b507f88af977b5421d81bb1a51ac95ba6/docs/development/product-intake-94.md).
  Workspace source `06f97616fc6333ec05444855abc4345b6cb1e088` pairs with Backend
  `ca5dd67427c47979666f21918966fcad0c78661d`. Use the seven standard Backend
  digest references, the matching Workspace digest and pinned Preview Keycloak
  from that intake. Keep Registry, optional model routes and assistance flags off.
- [ ] Use the [Platform pull-only procedure](https://github.com/erp4us-org/erp4us-platform/blob/09f7843b507f88af977b5421d81bb1a51ac95ba6/docs/development/pull-only-alpha.md#clean-host-rehearsal)
  once the reviewed `restricted-ai-off` signed bundle and qualified stores are
  available. At its browser pause, confirm that the seed jobs and owner readiness
  passed, the UI answers on `http://127.0.0.1:4200`, and Preview Keycloak discovery
  was verified at `https://127.0.0.1:9443`. Only these two listeners are reachable
  from the probe workstation. Finish through the Platform runner; its exit
  removes the disposable Compose project with `down --volumes`.

## Browser checklist

Start at `/local-access` in a fresh browser session. For each of the three default
seeded accounts, confirm real **Sign in with Keycloak**, callback to the
Workspace and a verified session before checking the role. Between roles, sign
out, finish any Keycloak prompt and verify the previous role's scope and
privileged data are gone. Use English labels for the steps below.

For paths hidden from a role, test direct routing in the signed-in tab without
reloading it: the Workspace keeps its access token in memory. In the local
browser console, use the following with the checklist's path in place of
`/administration`, then confirm the address and the rendered page:

```js
history.pushState(null, '', '/administration');
window.dispatchEvent(new PopStateEvent('popstate'));
```

- [ ] **Production — prepare one synthetic Article.** Confirm the NovaMotion
  scope. The [default product profile](https://github.com/erp4us-org/erp4us-platform/blob/09f7843b507f88af977b5421d81bb1a51ac95ba6/infrastructure/alpha/restricted-compose.json)
  seeds business partners, BOM and stock, but does not run the optional Article
  catalog seed. In **Master data → Register product**, save one synthetic record,
  for example SKU `DEMO-95-01`, name `Demo acceptance Article`, and require
  **Article registered.** This explicit write is fixture setup on the disposable
  stack. Reuse the same Article when repeating the read checks.
- [ ] **Production — classic Article read.** Enter `Find article DEMO-95-01`
  in the workspace goal and choose **Continue**. Search shows the exact SKU
  filter and selected organization. Open **DEMO-95-01 — Demo acceptance Article**,
  confirm the same SKU and name in Article detail, and note the `/products/<id>`
  path. Open **Search ERP** (`/search`) and submit the bare SKU; require the
  same detail path.
  With the browser Network panel open from sign-in, confirm the scoped Master
  Data GET succeeds, **Send this question for assistance** is absent, and no
  request goes to `/v1/workspace/goals` or a model provider.
- [ ] **Production — business read.** Open **Manufacturing**, select `NM-1000`
  revision `A` and choose **Calculate gross needs** for 10 pieces.
  The `NM-ENDPLATE` row shows `20 EA`. This is a calculation; stop
  before any Sales or Procurement write. Administration is absent from
  navigation and direct `/administration` requires a platform diagnostics grant.
- [ ] **Auditor — foreign-scope denial.** Confirm the other organization.
  `/search` for `DEMO-95-01` returns no matching Article in that organization.
  Open the NovaMotion Article path saved during the search and confirm that
  no Article details are disclosed. Manufacturing and Sales navigation are
  absent; direct `/manufacturing` asks for planning permission and shows no
  NovaMotion product or BOM.
  Direct `/administration` shows the permission requirement. The replay below
  checks the owner's `403` on the foreign Manufacturing product
  list and platform health; hidden navigation alone does not prove owner denial.
- [ ] **Platform monitor — health only.** Confirm **Platform operations** in
  the header with no business scope. In **Administration → Application health**,
  require owner-backed readiness for Master Data, Manufacturing and JetStream.
  In **Service administration**, expect **Runtime: platform access required**,
  **Logs: platform access required**, and no log-opening control. A health probe
  is separate from container state. Missing grants must not appear as an empty
  scan or log history. Positive runtime and redacted log checks require the
  separately provisioned [observer rehearsal](README.md#reviewed-owner-boundaries).
  Mark those positive checks **Not run** on the default seed.
- [ ] **Disabled actions.** In the published **Deployment and lifecycle**
  panel, **Restart service**, **Selective update** and **Reset demonstrator**
  each say **Unavailable** and offer no execution control. Do not execute
  lifecycle commands to demonstrate denial. The assisted goal path, AI/agent
  administration and model telemetry are outside this AI-off profile. Solution
  design and change-management actions in [erp4us#191](https://github.com/erp4us-org/erp4us/issues/191)
  are concepts, not additional steps or acceptance claims.

## Replay from the separate probe workstation

For [Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81),
start at the Platform runbook's [browser pause](https://github.com/erp4us-org/erp4us-platform/blob/09f7843b507f88af977b5421d81bb1a51ac95ba6/docs/development/pull-only-alpha.md#browser-checks-from-a-separate-probe-workstation).
The operator must have authenticated the `restricted-ai-off` bundle and reached
the pause after the runner matched the loaded images and running containers to
that bundle, verified TLS discovery, and checked seed and owner readiness. The
browser cannot verify what containers sit behind a port forward.

Use the two loopback-bound forwards on a separate, isolated probe workstation
with no external egress during the run. Compare the TLS certificate fingerprint
on both ends as in the Platform runbook. In a private directory **outside** the
UI checkout, make available the authenticated `manifest.json`, the public
Preview Keycloak `provider/localhost.crt` (never the key), and the operator's
locally generated default `credentials.json` with mode `0600`. Use the manifest
SHA-256 returned by trusted `erpctl release verify-bundle` for this paused run.

From a **probe-only UI checkout containing this replay**, install the lockfile
dependencies with `npm ci` and Chromium with `npx playwright install chromium`
per the [UI README](../../../README.md#standalone-local-checks). Record `git rev-parse HEAD`
as the **probe revision**. The target still serves the immutable Workspace
image at `06f97616fc6333ec05444855abc4345b6cb1e088`; do not start Angular or build
an image from the probe checkout.

```sh
# Set PRIVATE_PROBE_INPUTS to the absolute private directory described above,
# and VERIFIED_MANIFEST_SHA256 to the authenticated manifest hash.
env -u DEBUG -u PWDEBUG -u NODE_DEBUG \
  ERP4US_RESTRICTED_TARGET=synthetic-disposable-ai-off \
  ERP4US_RESTRICTED_UI_ORIGIN=http://127.0.0.1:4200 \
  ERP4US_RESTRICTED_IDENTITY_ORIGIN=https://127.0.0.1:9443 \
  ERP4US_RESTRICTED_MANIFEST="$PRIVATE_PROBE_INPUTS/manifest.json" \
  ERP4US_RESTRICTED_MANIFEST_SHA256="$VERIFIED_MANIFEST_SHA256" \
  ERP4US_RESTRICTED_CERT="$PRIVATE_PROBE_INPUTS/localhost.crt" \
  ERP4US_RESTRICTED_CREDENTIALS="$PRIVATE_PROBE_INPUTS/credentials.json" \
  npm run test:e2e -- --config playwright.restricted-acceptance.config.ts
```

Expect a `PASS` for each step and `Restricted browser acceptance: passed`.
The probe checks the manifest hash and all nine pinned publication references,
requires the two signed store roles, and verifies the AI-off public OIDC
configuration before loading credentials. It uses a fresh browser, pins the
local Keycloak public key, and runs all three roles in one tab through real
sign-out and sign-in. Its one explicit write creates a fresh `DEMO-…` Article;
leave it for the Platform runner's `down --volumes`. Reruns use a new SKU.
Use the dedicated configuration and its redacted reporter without debug
logging, traces, video or screenshots. An unexpected browser request fails the
probe. The reporter provides the total and up to eight rejected requests:
request kind and method, the `workspace`, `identity` or `other` origin class,
and a fixed route name (or `[redacted]`). It never reports raw URLs, query
strings, unknown paths, headers or bodies. Probe-side routing guards requests;
retain the runbook's isolated transport boundary for redirects and browser-level
traffic.

For [UI #113](https://github.com/erp4us-org/erp4us-ui/issues/113) and
[Platform #100](https://github.com/erp4us-org/erp4us-platform/pull/100), use this
revision for the **restricted** probe checkout and `RESTRICTED_BROWSER_PROBE`
in Platform's `scripts/alpha_product.py`. Keep the product checkout at
`06f97616fc6333ec05444855abc4345b6cb1e088` and all eleven image digests from the
reviewed alpha bundle. [Keycloak confirmation](https://github.com/keycloak/keycloak/blob/e514445f9dcdabc5bdcf67cab56c1e49655de067/services/src/main/java/org/keycloak/protocol/oidc/endpoints/LogoutEndpoint.java#L374-L409)
submits `POST /realms/erp4us-preview/protocol/openid-connect/logout-confirm` before
the browser returns to `/local-access`. Record both the completed
production sign-out and the verified auditor session, along with the final
zero-rejection outcome and teardown status. If it fails, retain the bounded
reporter summary with the sanitized Platform result.

This reuses the OIDC subset's check helpers and does not require rerunning that
subset separately for this checklist. Keep the Platform runbook's full
**pinned** product gate and recorded UI commit at its browser prompt; this
probe does not cover the separate order-to-procurement gate.

## Evidence

Record UTC date, image digests, seed/profile and Pass / Fail / Not run per
check, with reason and sanitized evidence. Keep only route paths, status codes
and visible outcomes; omit credentials, headers, callback URLs and raw logs.
Track results separately:

| Evidence | Status at replay delivery |
| --- | --- |
| Published pair, default role browser smoke | **Not run** — [Platform #95](https://github.com/erp4us-org/erp4us-platform/pull/95) verified exact image intake and pulls. Run the replay above under [Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81) once qualified MongoDB/NATS and the signed disposable product bundle are available. |
| Published pair, positive runtime/log evidence | **Not run** — needs an approved live observer and independent platform grants. |
| Exact-source compatibility | [UI `47877205226/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/attempts/1) exercised the same source pins with CI-built images. |
| Browser fixture coverage | `tests/restricted-acceptance-guard.spec.ts` covers opt-in, manifest and browser traffic guards. `tests/workspace-goal.spec.ts`, `tests/article-search.spec.ts` and `tests/diagnostics-preview.spec.ts` cover UI behavior with synthetic responses. |

[erp4us#152](https://github.com/erp4us-org/erp4us/issues/152) owns full
order-to-delivery seed proof; [erp4us#154](https://github.com/erp4us-org/erp4us/issues/154)
owns lifecycle acceptance beyond this read-only demo.
