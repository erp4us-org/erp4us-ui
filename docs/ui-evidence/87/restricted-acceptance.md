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
  Direct `/administration` shows the permission requirement. Run the existing
  auditor check below for owner-side `403` on the foreign Manufacturing product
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

## Repeatable checks and evidence

At the browser pause, the Platform runbook's [probe setup](https://github.com/erp4us-org/erp4us-platform/blob/09f7843b507f88af977b5421d81bb1a51ac95ba6/docs/development/pull-only-alpha.md#browser-checks-from-a-separate-probe-workstation)
prepares the pinned probe-only UI checkout and local synthetic sign-in. From
that checkout, run just the read-only OIDC subset for this checklist, after
installing the pinned dependencies and Chromium per the [UI README](../../../README.md#standalone-local-checks):

```sh
test "$(git rev-parse HEAD)" = 06f97616fc6333ec05444855abc4345b6cb1e088 &&
  ERP4US_REAL_OIDC_E2E=1 ERP4US_E2E_STATIC_RUNTIME=1 ERP4US_EXECUTION_E2E=0 \
  npm run test:e2e -- --workers=1 --retries=0 --trace=off --reporter=line \
  tests/preview-signin.spec.ts \
  --grep 'production planner calculates|other tenant cannot read|platform monitor sees'
```

Expect three passes, no skips. This subset leaves the Article setup and search
to the manual steps above. It does not replace the Platform runbook's full
product gate.

Record UTC date, image digests, seed/profile and Pass / Fail / Not run per
check, with reason and sanitized evidence. Keep only route paths, status codes
and visible outcomes; omit credentials, headers, callback URLs and raw logs.
Track results separately:

| Evidence | Status at checklist delivery |
| --- | --- |
| Published pair, default role browser smoke | **Not run** — [Platform #95](https://github.com/erp4us-org/erp4us-platform/pull/95) verified exact image intake and pulls. MongoDB/NATS qualification and a complete signed product fixture remain open under [Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81). |
| Published pair, positive runtime/log evidence | **Not run** — needs an approved live observer and independent platform grants. |
| Exact-source compatibility | [UI `47877205226/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/attempts/1) exercised the same source pins with CI-built images. |
| Browser fixture coverage | `tests/workspace-goal.spec.ts`, `tests/article-search.spec.ts` and `tests/diagnostics-preview.spec.ts` cover UI behavior using synthetic responses; see the PR for this change's results. |

[erp4us#152](https://github.com/erp4us-org/erp4us/issues/152) owns full
order-to-delivery seed proof; [erp4us#154](https://github.com/erp4us-org/erp4us/issues/154)
owns lifecycle acceptance beyond this read-only demo.
