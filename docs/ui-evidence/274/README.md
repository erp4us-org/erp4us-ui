# Synthetic Article evidence — Workspace walkthrough (#274)

Start `npm run start:mock`, open `/local-access` and choose **Sign in with
Keycloak** in the NovaMotion simulator. Use the existing Workspace header.
The captures show `/` in the compiled Angular mock profile from
`1f68ffa5c83293ff1d47b5beb8a101e5f1236293`, served with the same NovaMotion
simulator on loopback. Chromium is Playwright 1.65.1; both captures use the
NovaMotion Assembly and Distribution scope and comfortable density.

1. Type `motor` and press Enter. Classic Article results and **Show all
   results** are available immediately. Escape dismisses the result popup.
2. Open **Workspace conversation**. Check the displayed company and
   organization and choose **Preview synthetic evidence**. The verified
   `NM-MOTOR-24` reference shows its observed revision and UTC verification
   time. The **Classic Article results** disclosure shows the separate
   bounded catalog result returned by Registry.
3. Focus the reference and press Enter to read the current Article in Master
   Data. Pressing Escape before following the link closes the preview and
   returns focus to the conversation toggle. Switching company or organization
   clears the search and any previous preview.
4. In **NovaMotion simulation**, try `evidence-partial`, `evidence-disabled`
   and `evidence-outage`. Each has a distinct preview outcome and keeps
   classic results available.

| Running mock view | Setup | Capture |
| --- | --- | --- |
| Verified source with revision, observation time and keyboard focus | English, light, 1440 × 900 | [Desktop](desktop-preview.png) |
| The same source and navigation in the stacked header | German, dark, 390 × 844 | [Mobile](mobile-preview.png) |

The [Assistant panel pattern](../../design/page-patterns/assistant-panel.svg)
and [expanded search reference](../../design/references/search-03-assistant-expanded.svg)
call for one shared input, explicit scope, linked evidence and a usable
manual path. This preview uses the existing conversation panel and presents
references and coverage without an answer bubble. On narrow screens the
panel scrolls and the source revision stays beside its observation time.
The **Preview synthetic evidence** action is the opt-in; opening the panel
or submitting classic search sends no request to Registry. The simulator
walkthrough also exercises keyboard close, focus return and the exact
Article read. The screenshots are separate from the owner rehearsal.

## Targeted owner rehearsal

The runner uses [Backend `59cc4c09d69b53f4babec2e715a2dd894c76a341`](https://github.com/erp4us-org/erp4us/commit/59cc4c09d69b53f4babec2e715a2dd894c76a341),
two real owners, a fresh disposable MongoDB replica set reachable only on
loopback, and the Backend synthetic identity helper. Stop any existing UI
dev server first. From the pinned Backend checkout, with a disposable,
initialized MongoDB replica set listening on `$MONGO_PORT`:

```sh
cargo build --locked -p registry -p master-data
python3 -m venv "$TMPDIR/article-evidence-venv"
"$TMPDIR/article-evidence-venv/bin/python" -m pip install --require-hashes \
  -r tests/integration/requirements-observer.txt
"$TMPDIR/article-evidence-venv/bin/python" \
  "$UI_CHECKOUT/tests/support/run-workspace-article-evidence.py" "$MONGO_PORT"
```

`CARGO_TARGET_DIR`, if set, must be the same for both commands. The runner
creates new synthetic Articles, configures only the in-process Registry
fixture, and starts the source UI with the existing loopback proxy. It covers
Registry role and scope denials, suppression of a foreign-organization
reference, exact scoped navigation with a fresh Master Data read, stale
revision suppression, and the disabled state after changing scope.
With Compose, tear down the disposable project with `docker compose down
--volumes`. Browser fixtures exercise the remaining UI failure states:

```sh
npm run test:e2e -- tests/workspace-article-evidence.spec.ts
```

The [PR](https://github.com/erp4us-org/erp4us-ui/pull/275) records executed
checks and remaining coverage. The rehearsal uses fixture sign-in and does
not qualify a joined real HTTPS/OIDC profile.
