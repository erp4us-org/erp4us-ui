# Demonstrator: role walkthrough

For an acceptance run against the published pair, use the [restricted demo checklist](restricted-acceptance.md). The walkthrough below also describes source rehearsals and optional Administration fixtures.

## Sign in to the restricted preview

Use the approved loopback setup in the [Platform runbook](https://github.com/erp4us-org/erp4us-platform/blob/897f443acd23954864b9397e2f1ca0b64565c025/docs/development/restricted-demonstrator.md#health-and-browser-smoke). Open `http://127.0.0.1:4200/local-access`, then use Tab and Enter to choose **Sign in with Keycloak**. Use the account supplied for the scenario by the demonstrator operator. After the callback, confirm the company and organization in the header when a selection is available. To switch accounts, **Sign out**, complete any Keycloak prompt and start again from **Local demo access**. If Keycloak sign-in is missing, verify the approved origin and public OIDC configuration with the operator before continuing.

The default [Backend identity policy](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/scripts/preview-identity.py#L81-L94) provisions three synthetic identities. The [Master Data session contract](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/master-data-v1.yaml#L10-L35) reports organization grants separately from platform permissions.

| Default seed identity | Try this | Expected boundary |
|---|---|---|
| `production` | Confirm the NovaMotion scope. Find Article `NM-1000`, or open **Manufacturing** and choose **Calculate gross needs** for the released BOM. | The same scope allows Sales order confirmation and editing terms on draft purchase proposals. No Administration access. |
| `auditor` | Check the selected organization and open **Products**. Revisit the Manufacturing URL observed in the production walkthrough. | Article read only in the other organization. No NovaMotion Manufacturing data or platform health. |
| `platform-monitor` | Open **Administration** and inspect **Application health**. | `platform.health.read` only. No organization grant, container state, logs or lifecycle controls. |

The pinned [Platform SSH browser rehearsal](https://github.com/erp4us-org/erp4us-platform/blob/897f443acd23954864b9397e2f1ca0b64565c025/docs/development/restricted-demonstrator.md#hosted-qualification-and-resource-evidence) records real Keycloak sign-in/sign-out and owner denials for these accounts on its source-built profile. UI main [compatibility attempt `47858606758/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47858606758/attempts/1) also exercised them on both the source and static UI at the previous Backend pin. Approval, issuance, receiving and execution identities require opt-in profiles. No tenant-admin or general warehouse login is seeded by the default policy. Complete order-to-delivery seed evidence is tracked in [Backend #152](https://github.com/erp4us-org/erp4us/issues/152).

## Administration with separately provisioned grants

1. **Platform operator:** With verified platform grants, open **Administration**. Compare application readiness with the container state and scan times in **Service administration**. A failed probe and an exited container are different observations. **Absent** requires a complete, current scan of the three allowed services; a stale timestamp or no usable scan supports no current container state. Observation and expiry times in this panel are displayed in UTC.
2. **Health, runtime and logs are independently granted.** With `platform.health.read`, follow **View diagnostics** by keyboard to the matching probe or Article Relay heartbeat. With `platform.runtime.read`, inspect the allowed container states even if you have no health or log grant. With `platform.logs.read`, use **View diagnostic logs** for Manufacturing or Article Relay, or open the shared log panel. Browse earlier retained records or return to live updates. The API supplies at most 100 records per page, with allowlisted diagnostic codes and explicit gaps, subject to the 24-hour/5-MiB retention ceiling.
3. **Business and company-admin fixture sessions:** Without an explicit verified platform grant, there is no Administration navigation or platform evidence. A direct visit to `/administration` explains the permission requirement. The Diagnostics owner checks authorization again on every read. A scope switch clears previous evidence and closes the log window. Credential replacement or expiry drops the previous grants and evidence.

Review screenshots (Chromium, build at `30f3e73e055a4149aa93e55daec804d0ee9f3bf7`, served locally with synthetic browser fixtures):

- [Runtime-only grant: running, exited and absent containers, with a timestamped scan](runtime-desktop.png)
- [Operator: deployment evidence, blocked lifecycle actions and redacted diagnostic logs](operator-desktop.png)
- [Warehouse user: direct navigation on a narrow screen](warehouse-mobile.png)

## Reviewed owner boundaries

- Diagnostics `GET /v1/admin/application-health`, `GET /v1/admin/runtime` and `GET /v1/admin/diagnostic-logs` are defined by the [health](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/diagnostics-v1.yaml) and [runtime and log](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/diagnostics-runtime-preview-v1.yaml) contracts at the UI compatibility pin. Runtime and logs are backed by the optional [Platform observer at `454c7d10`](https://github.com/erp4us-org/erp4us-platform/blob/454c7d10dd5fd68f50b54dafa4c704c5ce320310/scripts/observe-preview-runtime.py). Its [existing integrated rehearsal](https://github.com/erp4us-org/erp4us-platform/actions/runs/47418376464) used Backend `1c05ca999d63525412cbae7235f829e21c14c5ac` and UI `ca21e197a13809173344dc2e898d57275990e5b6`; it is source-built loopback evidence for those pins only.
- An authorized **effective deployment read** exposing per-service image reference/digest and version is missing, along with release/override, uptime, resource and dependency projections. The observer publishes only the three fixed container states and scan timestamps. No build tag, UI version or health probe substitutes for those fields.
- Backend now defines a [typed, fail-closed restart boundary](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/docs/development/diagnostics-restart-preview.md) for Manufacturing. The owner returns `host_unavailable` without host evidence. [erp4us#154](https://github.com/erp4us-org/erp4us/issues/154) still needs an authenticated `erpctl` adapter and live proof for per-service restart, plus typed selective update and reset. The page labels these actions unavailable and sends no lifecycle commands.

`tests/diagnostics-preview.spec.ts` uses browser fixtures for role and scope changes, timestamp expiry, outages, denied reads, keyboard navigation and axe. `tests/diagnostics-observer.spec.ts` is opt-in in the pinned Platform rehearsal and uses real session and Diagnostics HTTP handlers. Neither proves a live VPS configuration.
