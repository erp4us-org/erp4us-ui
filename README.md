# ERP4US Workspace UI

The Angular workspace of [ERP4US](https://erp4us.org), including navigation, user-facing business workflows, design system, localization and browser tests. Business data, authorization and business rules remain owned by backend services; the browser consumes their published contracts and must not invent domain behavior.

**Status: integration preview, not a production distribution.** The standalone UI and its required compatibility workflows have landed under [erp4us#190](https://github.com/erp4us-org/erp4us/issues/190), including runtime diagnostics in [UI #9](https://github.com/erp4us-org/erp4us-ui/pull/9). Develop UI features here; the original monorepo UI is retained during reconciliation of legacy open PRs, including [#131](https://github.com/erp4us-org/erp4us/pull/131) and [#138](https://github.com/erp4us-org/erp4us/pull/138). Use synthetic data and a disposable local environment.

## Repository map

- [erp4us](https://github.com/erp4us-org/erp4us): business services, domain contracts, architecture, requirements and central roadmap.
- [erp4us-sdk](https://github.com/erp4us-org/erp4us-sdk): technical messaging/identity libraries and shared protocol compatibility; not a direct Angular dependency.
- [erp4us-platform](https://github.com/erp4us-org/erp4us-platform): installation, runtime orchestration, cross-service integration and lifecycle tooling.
- [Project website](https://erp4us.org).

## Standalone local checks

Use Node from `.nvmrc` and Python 3. Select focused commands from this list for the affected behavior. Use existing CI for expensive suites it covers and run a focused local rehearsal when it fills an evidence gap. From this repository root:

```sh
npm ci
npm audit --audit-level=high
python3 scripts/quality/check-ui-format.py
python3 scripts/quality/test_verify_compatibility_attempt.py
python3 scripts/quality/test_workspace_promotion.py
npm run lint
npm run typecheck:tests
npm run build
npx playwright install chromium
npm run test:e2e -- --grep-invert 'real API:'
```

The last command runs browser fixtures; opt-in Manufacturing, Sales, real OIDC and live receipt-timing tests remain skipped when their environment flags are absent. The real Article registration test is deliberately excluded from this **fixture-only** command, not deleted. The unfiltered `npm run test:e2e` continues to require a running backend. Use `npm start` for the local UI; the development proxy targets loopback only.

## Pinned backend integration (transition)

For local development, follow the [backend synthetic quickstart](https://github.com/erp4us-org/erp4us#run-the-first-slice), then run `npm start` from this repository with the loopback proxy targeting the disposable backend. The legacy integration helpers expect backend fixtures next to the UI; use a separate disposable checkout of the matching pinned backend rather than modifying the original source tree.

Two required CI checks cover different scopes:

| Check | Evidence |
| --- | --- |
| `quality-gate` | Standalone lint, formatter ratchet, typecheck, audit, build and fixture browser tests; real Article, opt-in receipt-timing, BOM revision and supplier quote lanes against their exact backend pins. |
| `backend-compatibility-gate` | Builds the seven standard service images from the same pin once per complete attempt. Runs the Manufacturing/Sales/Procurement and real OIDC browser lanes with both the source server and the same-attempt static UI image. The real OIDC lanes separately verify and pull the pinned identity artifact. The exact static UI image also runs the two HTTPS profiles, routing smoke, browser fixtures and advisory scan. |

The Article and standard compatibility lanes pin backend `ca5dd67427c47979666f21918966fcad0c78661d` ([canonical main CI, attempt 1](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/attempts/1)). The receipt-timing lane qualifies a separate, opt-in proof build. The previous shared pin was `21b1b57d5a4d6fa2bff66930161309b688ffc884`. The catalog still contains seven standard images and lists Registry separately as optional. Compare these exact runtime selections:

| Runtime evidence | Reviewed source and artifact |
| --- | --- |
| Standard backend OCI bundle | [Artifact `16068847094`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/artifacts/16068847094), backend main attempt 1. This is separate from the images built and reused within each UI CI attempt. |
| Optional Registry OCI candidate | [Artifact `16066669325`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/artifacts/16066669325), same backend main attempt, Linux amd64 manifest `sha256:de3d22f4d7a9dc7d6e40b1c39c5f512d3399cad31f66410a768ab06cfe007094`. |
| Published backend images | [Owner receipt `16081301031`](https://github.com/erp4us-org/erp4us/actions/runs/47866696370/artifacts/16081301031) records digest readback for the seven standard roles and optional Registry from `ca5dd674`. |
| Keycloak OCI image | Unchanged source `014ce2eae7cfba52aae415027e45597f6591be14`, `ghcr.io/erp4us-org/preview-keycloak@sha256:6516ee25d7eb95cc6eaf222eace815333314d8f52ddae74fcbcaf7d6d1cd9520`. |
| Published static Workspace UI | [Publication receipt `16094225425`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47893645198/artifacts/16094225425) binds [candidate `16087910818`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/artifacts/16087910818) at UI main `06f97616fc6333ec05444855abc4345b6cb1e088` to the immutable image qualified with `ca5dd67427c47979666f21918966fcad0c78661d`. See the [restricted demo checklist](docs/ui-evidence/87/restricted-acceptance.md) for product smoke prerequisites. |

See [UI CI](.github/workflows/ci.yml), [backend compatibility](.github/workflows/backend-compatibility.yml), and the [rehearsal script](scripts/rehearsal/backend-compatibility.sh). The earlier [UI CI](https://github.com/erp4us-org/erp4us-ui/actions/runs/47409312309) and [compatibility](https://github.com/erp4us-org/erp4us-ui/actions/runs/47409312329) runs passed on UI main `ca21e197a13809173344dc2e898d57275990e5b6` with the source pins in those runs, including the locked external SDK adoption. The separate [Platform live rehearsal](https://github.com/erp4us-org/erp4us-platform/actions/runs/47418376464) passed against this UI main revision and backend main `1c05ca999d63525412cbae7235f829e21c14c5ac`. The fixture-only job does not build backend services; the current live gates still build pinned backend source. Artifact-only integration against independently published business service images and the final distribution remain open under [#144](https://github.com/erp4us-org/erp4us/issues/144). This does not block development in the standalone UI.

## Static UI runtime candidate (Linux amd64)

The [Dockerfile](Dockerfile) builds Angular with the Node pin and `npm ci`; only browser build output and the nginx configuration are added to the non-root runtime. `/healthz` checks the UI listener; check each backend owner separately. The [Compose service](runtime/compose.yaml) publishes HTTP on `127.0.0.1:4200`, uses a read-only filesystem with temporary scratch space, and expects these owner DNS names and ports on its Compose network:

| Same-origin API | Upstream |
| --- | --- |
| `/v1/admin/**` | `diagnostics:8091` |
| `/v1/sales/**` | `sales:8092` |
| `/v1/inventory/**` | `inventory:8093` |
| `/v1/procurement/**`, `/v2/procurement/**` | `procurement:8094` |
| `/v1/manufacturing/**` | `manufacturing:8090` |
| Other `/v1/**`, including `/v1/session` | `master-data:8080` |

Methods, paths, query strings and bearer headers go to the owners. Other versioned API paths return 404. Deep links and `/auth/callback` load the Angular shell; missing assets and owner errors retain their HTTP status.

For sign-in, add [the OIDC overlay](runtime/compose.oidc.yaml) and set `ERP4US_UI_PUBLIC_OIDC_FILE` to the absolute path of the administrator-owned public JSON file. The same image uses either [the HTTPS installation contract](docs/workspace-https-runtime.md) or one of the explicit loopback development profiles. The pinned preview identity helper still produces `{"issuer":"https://127.0.0.1:9443/realms/erp4us-preview","clientId":"erp4us-workspace"}` for `http://127.0.0.1:4200`. The mount is read-only and the response is non-cacheable. Leave the overlay out for a 404 and no OIDC sign-in. Never mount the identity configuration directory, private keys or credentials.

For local smoke on a disposable daemon, install the browser tooling from the standalone checks, select the disposable `COMPOSE_PROJECT_NAME`, and run:

```sh
docker build --platform linux/amd64 --tag erp4us-ui-runtime:local .
ERP4US_UI_RUNTIME_IMAGE=erp4us-ui-runtime:local bash scripts/rehearsal/static-runtime.sh
```

The script tests the image, deep links, API ownership, forwarding, denials, owner outages and the mounted public file, and runs the existing browser fixtures. It removes its Compose project and volumes on exit. The hosted live lanes separately prove the real Keycloak login/callback and pinned business flows. Use `npm start` for the source fallback; the development proxy still targets loopback.

Hosted CI builds one OCI archive and uses it for the static browser lanes. The archive carries the Linux amd64 manifest digest, source commit, archive checksum, SPDX SBOM and BuildKit provenance; the scan report identifies the same image and gates on fixable HIGH and CRITICAL findings. The main-only candidate job packages the exact tested archive and evidence after the gate succeeds. See [Workspace development image promotion](docs/workspace-runtime-promotion.md) for verified GHCR transfer and the evidence handoff to Platform. BuildKit provenance is unsigned. For rollback, select the previous reviewed UI and compatible owner set or use the source path.

For **Pinned backend compatibility**, choose **Re-run all jobs** when retrying a failed attempt. Each attempt has its own immutable backend images, UI archive and scan artifact. The gate checks that all seven builders, the UI builder, runtime verification and all four browser jobs succeeded in that attempt; inherited successes do not qualify. The main-only candidate downloads the archive and scan by their producing artifact IDs. Record the final candidate's exact artifact ID and run attempt for [offline review](https://github.com/erp4us-org/erp4us/blob/f4ecac7caa21ebe7857557cb50ffda31a547660c/docs/development/runtime-promotion.md).

## Article retrieval recovery

On the Article detail page, retry an unavailable read without entering the ID again. Denial and a missing record remain distinct. If the access context changes, the previous result is cleared and retrieval requires an explicit retry in the new context. This ports the contribution in [erp4us#138](https://github.com/erp4us-org/erp4us/pull/138); the original PR remains preserved until this standalone port is verified.

See the [cutover evidence](docs/ui-cutover.md) for the upstream reconciliation, pinned run history and rollback procedure.

### Article units — isolated opt-in

Open an existing Article under **Products** to read its stock increment and effective purchasing and sales defaults. **View help** explains the fields and gives exact quantity examples in English and German. Unconfigured Articles, including service-only Articles, can stay unconfigured. An owner-confirmed absence, access denial and unavailable evidence appear separately.

The [Master Data contract from Backend #376](https://github.com/erp4us-org/erp4us/blob/0748f19acaea2e0f930661012eb521088afca86f/docs/development/article-unit-roles.md) requires `master-data.article-unit-roles.read` in the selected scope. A steward also needs `master-data.article-unit-roles.write` to edit and explicitly save against the displayed configuration revision. To select an additional stock or sales unit, look up its registered ID under `master-data.unit.read`. The owner exposes a scoped exact ID read; there is no unit list or code search.

Purchasing inherits stock unless the steward explicitly chooses a pack override. With `master-data.article-pack-rule.read`, the owner exposes the current rule for that Article for selection. A recorded pin can be kept even if a newer rule exists. Discovering any other historical revision would require an authorized historical lookup from Master Data. Pack revisions are evidence for the unit configuration; saving it does not revise the legacy pack rule, the Article's general fields, quotes or inventory. After a conflict or uncertain save, read the current configuration before editing again. For an uncertain save, the UI compares that read with the submitted revision and settings.

In a disposable loopback profile with compatible Master Data, set `articleUnitRoles: true` in the existing public `demo-oidc.json` for `http://127.0.0.1:4200`. The flag defaults to off and changes no grants. Removing it disables the section and leaves recorded owner revisions intact. No shipped profile, Alpha.2 pin or model route opts in. `npm run test:e2e -- tests/article-unit-roles.spec.ts` uses browser fixtures. The [exact Backend main run](https://github.com/erp4us-org/erp4us/actions/runs/48196310860/attempts/1) passed with the real owner and store and synthetic identity. A joined opt-in browser run through real HTTPS/OIDC still requires a reviewed profile with the added scoped grants.

## Workspace shell

The shared header groups verified company/organization selection, language, theme, density and the existing Local demo access entry where available. Open **Preferences** to change display settings. Collapse the module rail to icons without losing the translated link names or tooltips; **Module navigation** opens or closes the current module's links. Escape closes that navigation and returns focus to its toggle.

The permanent footer shows the UI package version and explicitly marks the deployment environment unknown. The [Platform distribution work](https://github.com/erp4us-org/erp4us-platform/issues/68) tracks versioned runtime composition; the UI has no public deployment environment projection. The application health link uses the [existing platform diagnostics contract](https://github.com/erp4us-org/erp4us/blob/8a4e0c15dfb205e547fd6530769a40a1453aed0b/contracts/openapi/diagnostics-v1.yaml) and shares its read with Administration. Only a verified `platform.health.read` grant enables that read. The summary describes application probes; it surfaces failed probes and an observed stale Article Relay heartbeat. The footer treats observations older than two six-second polling periods as stale and reports denied or unavailable reads separately.

Open **Notifications** from the footer and close the drawer with Escape or its close button. Notification delivery and unread totals require a scoped Notifications projection ([backend architecture](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/docs/architecture/baseline.md)); user-facing background job activity needs an owner projection ([workspace RFC #191](https://github.com/erp4us-org/erp4us/issues/191)). The shell shows these as unavailable and does not derive counts or jobs from diagnostics counters.

## Read-only service administration

Open **Administration** to compare probe readiness with the optional observer's timestamped container states for Master Data, Manufacturing and Article Relay. The probe evidence shares the footer's health read. The [runtime and log contracts](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/diagnostics-runtime-preview-v1.yaml) require independent platform grants. Choosing Manufacturing or Article Relay filters the already bounded diagnostic log window in the browser, with the same live and history controls. A company or organization switch closes the previous log window and clears observations before loading the new context.

**Manufacturing restart preview** shows access denied to diagnostics users without `platform.service.restart`. A verified platform grant lets the operator open Administration and see that the preview is unavailable and execution is disabled. See the [restart preview owner handoff](docs/administration-restart-preview.md) for the development-only pin and the gaps that prevent a safe browser preview.

With `platform.health.read`, **Check model status** shows Registry's optional chat (fast route) and embedding capabilities separately. The [reviewed Registry response at `c6b990b2`](https://github.com/erp4us-org/erp4us/blob/c6b990b2f03584eb44768d5e02ba85544cda3a9c/docs/development/workspace-intent-pilot.md#draft-internal-http-interface) gives local configuration and callability, without probing a provider. Legacy responses do not establish either capability's status. Classic business search stays available without AI. A compatible deployment needs an exact same-origin `GET /v1/admin/workspace-model-health` route to the trusted Registry owner ahead of the generic diagnostics route. The published alpha and standard compatibility profile do not wire this optional Registry route; [`tests/model-capability-status.spec.ts`](tests/model-capability-status.spec.ts) supplies browser fixture evidence.

See the [demonstrator role walkthrough](docs/ui-evidence/87/README.md) for the seeded demo accounts, sign-in and scope checks, and separate Administration fixture evidence.

## Global workspace input

With a verified organization grant, use **What do you want to do?** in the separate workspace entry below the shared header to open one supported goal:

| Goal | Example and next step |
| --- | --- |
| Article lookup | `Find article NM-1000`, `Finde Artikel NM-1000`, or `Find article named "Input socket"` runs the existing exact, read-only search. |
| Manual purchase draft | `Order 20 input sockets` or `Bestelle 20 Eingangsbuchsen` prefills an exact Article name and whole-piece quantity for preview. The full machine phrases below are also supported. |
| Supplier confirmation | `Record supplier confirmation` or `Lieferantenbestätigung erfassen` opens the issued-line evidence form. If the references are already known, append the plan, purchase order and line IDs in that order to prefill the direct form. Enter the remaining evidence and preview explicitly. |
| Supplier prices | `Preview supplier prices` or `Lieferantenpreise prüfen` opens the scoped supplier and CSV form when the preview is enabled. |
| Frozen material shortages | `Explain material shortages` or `Materialengpässe erklären` opens the exact-plan form. Append the order, line and plan IDs in that order to read the plan directly. |
| BOM revision | `Define a BOM revision` or `Stücklistenrevision anlegen` opens the authoring and exact-read form. Current alpha runtimes report it unavailable. |
| Stock below a threshold | `Which items have fewer than 10 pieces available?` or `Welche Artikel haben weniger als 10 Stück auf Lager?` prefills an exclusive threshold for an explicit warehouse selection. |

Choose an example for the selected grant and installed, enabled modules to fill and focus the goal field. Submit it separately with **Continue**. For an incomplete read-only phrase such as `Find article with SKU`, `Find article named`, or `Which items have fewer than pieces available?`, the field keeps your text and asks for the missing value or links to the corresponding authorized form. Opening that form does not run a search or select a warehouse. Unsupported or ambiguous requests keep the text and point to examples and navigation. If there are no supported goals in the current scope, the guidance explains this in place of the examples. Routing keeps prefills in memory and clears them when the access scope changes. A purchase preview, draft save and confirmation apply are separate actions in their existing forms. The direct workflow links below the goal and their routes remain available with their existing grants.

### Understand a supplier quote — synthetic, off by default

Set `quantityPriceFixture: true` in the existing loopback `demo-oidc.json` for `http://127.0.0.1:4200` and open **Understand a supplier quote (synthetic)** in the Workspace goal entry with a verified organization selected. No shipped profile enables it. Load an example or enter the quantity, units, nonnegative price, currency and positive price basis manually. The sample pack sheet `PACK-12 / 1` is available only as explicitly selected synthetic fixed evidence for `CASE` → `EA`; the service example uses `H` without a conversion or warehouse. Select **Preview exact values** to compare the original terms, equivalent prices per 1/100/1000, and the exact net line amount. A missing, incompatible or unrepresentable conversion leaves the converted quantity and line amount unknown; a known quoted price can still be compared across bases.

Enter ungrouped decimals using the current Workspace language (point in English, comma in German). Changing an entry or the language invalidates the displayed preview; closing the panel or changing scope clears the form. The fixture follows the [approved ADR 0009 value semantics](https://github.com/erp4us-org/erp4us/issues/354#issuecomment-7520124079) and the contextual examples in [SDK #108](https://github.com/erp4us-org/erp4us-sdk/pull/108): 18 integer and 6 fractional digits, with whole `EA` and `CASE`, up to 3 decimal places for `KG`, and up to 2 for `H` in quantity and basis. EUR, USD, CHF, GBP and CNY use two currency decimals. Nonterminating values appear as exact ratios. The separate synthetic net result rounds the exact line once using `half-even-v1`; an out-of-range Money result leaves the rounded amount unknown. For example, 2 CASE of 12 EA at EUR 0.45 per 100 EA yields EUR 0.108 exact and EUR 0.11 in the rounding preview. The fixture has no measured receipt, tax, FX or posting; the posted amount stays unknown.

The fixture context and rounding version do not establish scoped owner policy or a wire contract. This synthetic panel makes no quote-related network calls.

Run `npm run test:e2e -- tests/quote-values.spec.ts tests/quote-entry-preview.spec.ts` for exact-arithmetic and browser fixture checks.

### Review a supplier quote — isolated owner-backed opt-in

Open **Review a supplier quote** in the Workspace goal entry or directly at `/supplier-quote-drafts`. An isolated synthetic profile with [Backend #373 at `5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0`](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/contracts/openapi/procurement-v1.yaml) may set `supplierQuoteDrafts: true` in its existing public `demo-oidc.json`. The flag changes no grants. The previews and saves need `procurement.supplier-quote-draft.write`, `master-data.article-pack-rule.read` and `master-data.partner.read` in the selected verified scope. Exact readback with either reader needs `procurement.supplier-quote-draft.read`.

Find the Article by SKU or exact name with `master-data.article.read`, and the supplier by code or exact name with `master-data.partner.read`. Choose the exact result before entering the quote reference and original terms. Master Data exposes [exact Article reads and a scoped partner list](https://github.com/erp4us-org/erp4us/blob/bf745346b0f934144d8b7a3a5d35c067872cc558/contracts/openapi/master-data-v1.yaml). The partner list has no server-side code or name filter; **Check the next supplier page** continues the search when the list is incomplete. An Article name search returns at most five matches; use the SKU to narrow a truncated result. Known IDs remain usable manually, including for a quote buyer without Article lookup permission. Pending lookups and selections clear on scope or session change. [Backend #366](https://github.com/erp4us-org/erp4us/pull/366) confirms the synthetic NovaMotion buyer already has both lookup grants.

**Preview with Procurement** shows the scoped pack-rule revision, converted stock quantity and exact and rounded amounts from the owner. **Save non-binding draft** separately submits the reviewed terms and rule revision. Editing terms or changing scope invalidates the review; a conflict requires a new owner preview. If save acknowledgement is uncertain, retry the same draft ID and command in the original verified session, or check the exact ID with read permission. A missing read does not resolve an uncertain save. The pending command is in memory; keep the displayed ID for readback after a reload or sign-in. Saved readback shows the original pack evidence even after the current rule changes. Model-assisted interpretation, when available, supplies terms for the same explicit preview and save; this profile has no provider or model tool for quotes. The joined real HTTPS/OIDC browser proof is tracked in [Platform #118](https://github.com/erp4us-org/erp4us-platform/issues/118).

By default **Preview with policy revision 2** is read-only. For the isolated writer rehearsal, also set `supplierQuoteReviewedSave: true` and [configure the compatible Procurement writer](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/docs/development/supplier-quote-policies.md). Choose **Review with rounding revision 2**: Procurement returns the half-up result (exact EUR 1.005 → EUR 1.01) and binds it to the displayed draft ID. Choose **Save non-binding draft with revision 2** to send the same terms with the opaque review token. Editing the terms, switching scope or losing authentication discards the review. A conflict requires another review and explicit confirmation. An uncertain save can be retried with the same ID and body while the original scope and verified session remain selected. After scope change, reload or sign-in, keep the displayed ID for readback in the original scope; a missing read does not resolve an uncertain save.

**Read with recorded policy** reopens the exact draft with its original revision 1 / half-even or revision 2 / half-up evidence. Revision 1 still shows EUR 1.00 for the same midpoint after a pack-rule change. Removing `supplierQuoteReviewedSave` restores the read-only revision 2 preview and retains the recorded-policy reader. To disable first revision 2 saves at the owner, remove its review-key configuration and keep the compatible owner and reader for historical readback and authorized replay. Alpha.2 and the standard revision 1 preview/save keep their existing defaults.

The browser fixture suite (`npm run test:e2e -- tests/supplier-quote-draft.spec.ts`) uses the legacy, recorded-policy and [reviewed-save](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/contracts/examples/procurement/supplier-quote-reviewed-save.json) owner wire examples. The `pinned-supplier-quotes` CI job builds both owners at the exact #373 pin and exercises scoped lookup, the midpoint under both policies, stale review after a real pack-rule revision, concurrent save and replay, frozen readback and owner denials. It uses synthetic identity with actual owner HTTP responses. The joined real HTTPS/OIDC revision 2 proof is tracked in [Platform #120](https://github.com/erp4us-org/erp4us-platform/issues/120); [Backend #368](https://github.com/erp4us-org/erp4us/issues/368) can hand off proposed terms to the same explicit buyer review. With standalone prerequisites and an assigned disposable `COMPOSE_PROJECT_NAME`, run `bash scripts/rehearsal/supplier-quotes.sh "$BACKEND_CHECKOUT"` against a clean checkout of the pin. The script generates a disposable review key and removes it and the Compose project and volumes on exit.

#### Model-assisted terms — isolated opt-in

The [Registry contract from Backend #374](https://github.com/erp4us-org/erp4us/blob/8c466f3b1dd9404a335325d3f212e1ebe513dfea/docs/development/workspace-intent-pilot.md#supplier-quote-review-handoff-368) is additive to the existing Workspace pilot. In a reviewed isolated profile with that Registry capability and the reviewed Procurement writer, set `supplierQuoteModelAssistance: true` alongside `workspaceIntentGateway`, `supplierQuoteDrafts` and `supplierQuoteReviewedSave`. The pilot fixture flag must be off. The existing [exact ingress marker and scoped goal route](#optional-intent-pilot--off-by-default) apply. The model path also requires the same three scoped grants as a manual preview. Removing the model-assistance flag restores manual entry without changing the owner or the reviewed writer.

Enter `Review supplier quote: 2 cases of 12, EUR .45 per 100 pieces` in the workspace goal and choose **Suggest quote terms with model assistance**. The browser sends the goal text only as business input. The proposal shows the reported pack size and missing fields; `per 100` leaves the price unit unknown. **Use suggested terms in buyer review** fills editable commercial fields in the existing form. Select exact Article and supplier records, enter the supplier quote reference, and explicitly complete any missing terms. **Review with rounding revision 2** then asks Procurement for a fresh draft-specific review. If its scoped pack rule confirms 12 EA per CASE, the example yields 24 EA and an exact EUR 0.108 / rounded EUR 0.11. A pack mismatch blocks confirmation. Only **Save non-binding draft with revision 2** sends the owner-issued token back to Procurement. Reloading or switching scope discards the proposal.

The assisted cases in `tests/supplier-quote-draft.spec.ts` exercise the handoff with synthetic browser responses. The joined real HTTPS/OIDC Registry-to-buyer handoff remains to be verified under [Backend #368](https://github.com/erp4us-org/erp4us/issues/368). No shipped profile opts in.

### BOM revisions and gross material requirements — isolated opt-in

Open **Define and preview a BOM revision** below the workspace goal, enter the goal above, or open `/bom-revisions`. The selected verified scope needs `manufacturing.plan.read` to read authored revisions and preview them. Authoring additionally requires both `manufacturing.bom-revision.create` and `master-data.article.read` in that same scope.

Look up an existing Article by exact SKU and explicitly use it as the output or add it as a component. For each component choose a leaf or enter an exact existing assembly revision and whole pieces per one output EA. **Save new immutable revision** is a separate action. Manufacturing validates scoped references, exact pins and cycles. A duplicate leaves the stored definition unchanged. On acknowledgement the UI reads the exact SKU/revision; if the outcome is unknown, **Check the exact revision** performs only a read and compares the stored definition with the submitted one. An absent read does not resolve an unknown save. Changing scope or expiring the session clears the page; return to the original scope and use the exact-read form to verify an earlier save. From a stored revision, explicitly preview gross requirements for 1–1,000 output EA. This uses Manufacturing totals and establishes no stock, price, readiness or run release.

The [owner OpenAPI](https://github.com/erp4us-org/erp4us/blob/8a0b421a786b5fbae61402ad72ebb86bb2874b57/contracts/openapi/manufacturing-v1.yaml) from [Backend #349](https://github.com/erp4us-org/erp4us/pull/349) is newer than the alpha compatibility pin. Only a disposable loopback profile with that owner and its Master Data peer may set `bomRevisionAuthoring: true` in its existing public `demo-oidc.json` at `http://127.0.0.1:4200`. The flag changes no grants. Removing it disables the workflow. No public ingress, shipped profile or published pin changes.

The `pinned-bom-revisions` CI job builds both owners from the exact #349 merge and runs the upstream Manufacturing integration suite and the live browser test. The browser test opts in through public metadata and uses the real session, Article lookup, create, exact read and preview responses. It verifies a tray nested in a repair kit and cross-scope absence. With the standalone prerequisites installed and the assigned disposable `COMPOSE_PROJECT_NAME`, reproduce it from the UI root with `bash scripts/rehearsal/bom-revisions.sh "$BACKEND_CHECKOUT"` against a fresh checkout of that SHA. The script removes its Compose project and volumes on exit. `npm run test:e2e -- tests/bom-revision.spec.ts` separately exercises the browser with synthetic failure and recovery responses.

### Supplier price-list preview — off by default

The workspace link and `/supplier-prices` require existing `master-data.partner.read` and `master-data.supplier-catalog.read` in the selected verified organization. Choose a supplier from the scoped list, paste CSV and select **Preview CSV**. Only this explicit action sends the CSV to the same-origin Master Data owner. The [reviewed contract from Backend #308](https://github.com/erp4us-org/erp4us/blob/5d5e6da6b279a0f1139c7a63ed7f67a5575ab375/contracts/openapi/master-data-v1.yaml) preserves original source lines and exact proposed values and distinguishes unknown current price, missing mapping, duplicates, conflicts, invalid rows and unavailable lookups. A mapping does not establish a current catalogue price. There is no approval or write.

The current Backend compatibility pin includes this route. Browser evidence in `tests/supplier-prices.spec.ts` uses synthetic responses. For isolated loopback qualification with a compatible Master Data build and synthetic data, opt in with `supplierPricePreview: true` in the profile's existing public `demo-oidc.json`. Remove the flag to disable the preview. No shipped profile enables it.

### Cost forecast comparison — browser fixture only

**Compare cost forecasts (synthetic)** in the Workspace goal entry first shows what a single owner input supports. The fixture from [Backend #340 at `7271b9d4`](https://github.com/erp4us-org/erp4us/blob/7271b9d46e9e857fdbc84293a20a8932782f0750/docs/development/job-cost-owner-evidence.md) shows one locally issued Procurement line: 12 EA of `NM-ENDPLATE`, gross EUR 361.20. The business cutoff includes issuance at the cutoff; the fixture observation describes when the read is known in the test. Expand **Scoped purchase line provenance** for scope, Sales attribution, Procurement references and pinned revisions. This commitment is neither an actual cost nor a financial open balance. The approved baseline, comparable plan, recognized actuals, open commitments, approved rates/quotes and uncommitted remaining estimate are unknown. Remaining cost, completion cost and both variances have no numeric result.

[`cost-forecast-owner-v1.json`](tests/fixtures/cost-forecast-owner-v1.json) serializes the executed deterministic owner assembly test, retaining its exact test pins and timestamps. It is not a capture of the live NovaMotion CI run. The existing authorized Procurement GET returns an issued batch; the pinned assembly and unresolved forecast inputs are a Backend test adapter output, with no stable authorized read for that assembled result or published job-to-purchase pin lookup. This UI proof does not call the batch endpoint. Given a checkout at the exact Backend #340 revision, reproduce the asset and run the pinned owner tests:

```sh
python3 -B -m unittest discover -s "$BACKEND_CHECKOUT/tests/contracts/cost_forecast" -v
python3 -B tests/fixtures/export-cost-forecast-owner.py "$BACKEND_CHECKOUT" > "$TMPDIR/cost-forecast-owner-v1.json"
diff -u tests/fixtures/cost-forecast-owner-v1.json "$TMPDIR/cost-forecast-owner-v1.json"
```

In the separate **Synthetic calculation scenarios**, compare the approved baseline, recognized actuals, open commitments and other remaining work before and after recognition, and see an alternate estimate at the same business cutoff. Open **Source revisions** for the selected evidence history. The service-only example records an empty commitment snapshot without using Inventory; missing remaining-work evidence leaves the completion cost and variance unknown. The variance shown is completion cost against the approved baseline; the interchange supplies no comparable-plan amount for an actual-to-date variance.

[`job-forecast-v1.json`](tests/fixtures/job-forecast-v1.json) is the four-case [SDK #84 interchange export](https://github.com/erp4us-org/erp4us-sdk/blob/cf2237035cb448fadbd86a652ecfbfdeed8e7989/docs/compatibility/job-forecast-fixture.md) at `cf2237035cb448fadbd86a652ecfbfdeed8e7989`, with only JSON whitespace formatted. Run the linked exporter against Backend `524a71aa42713a8da6215b724e6d31964a2a14ba`, then run the independent SDK reader on the JSON. [`service-forecast-v1.json`](tests/fixtures/service-forecast-v1.json) separately projects the result of the [service-project test in Backend #330](https://github.com/erp4us-org/erp4us/blob/524a71aa42713a8da6215b724e6d31964a2a14ba/tests/contracts/cost_forecast/test_forecast.py), using the same amount, cutoff and source fields. Angular presents owner-computed totals and uses integer cents for the remaining subtotal and baseline comparison.

To review the proof, run `npm run test:e2e -- tests/cost-forecast.spec.ts` on the existing loopback browser fixture profile. The test supplies `costForecastFixture: true` through `demo-oidc.json`, the reserved synthetic scope in its verified session fixture, and the three test-only JSON assets. Fixture GETs carry no credentials or scope headers. A scope change discards the proof. Removing the flag hides the action. The fixtures are outside the shipped asset directory; there is no live costing endpoint or permission. Future runtime decisions remain with [erp4us#129](https://github.com/erp4us-org/erp4us/issues/129) and [erp4us#128](https://github.com/erp4us-org/erp4us/issues/128).

### Shared capacity explanation — browser fixture only

**Explain capacity conflicts (synthetic)** in the Workspace goal entry shows why `build-Y` cannot use the test bench and qualified technician in the requested window. Both resources are already committed to `build-X`; changing benches in the same window leaves the technician conflict and introduces bench downtime. Compare the suggested but unbooked window with the same candidate when qualification evidence is missing. The service-only example uses qualified time without a bench, BOM or inventory. All times are UTC. Each window exposes **Source revisions** alongside the shared evidence cutoff.

[`capacity-v1.json`](tests/fixtures/capacity-v1.json) projects the actual evaluator output from [Backend #332 at `e01778a1`](https://github.com/erp4us-org/erp4us/blob/e01778a103747bcaffecb071f732da994fb0a990/docs/development/synthetic-capacity-explanation.md). Given a checkout at that exact revision, reproduce the browser data and run the owner fixture suite from the UI root:

```sh
python3 -m unittest discover -s "$BACKEND_CHECKOUT/tests/contracts/capacity" -v
python3 tests/fixtures/export-capacity.py "$BACKEND_CHECKOUT/tests/contracts/capacity" > "$TMPDIR/capacity-v1.json"
diff -u tests/fixtures/capacity-v1.json "$TMPDIR/capacity-v1.json"
npm run test:e2e -- tests/capacity.spec.ts
```

The browser suite supplies `capacityFixture: true` through the existing loopback `demo-oidc.json`, a verified session fixture with the reserved synthetic scope, and the test-only JSON. The read sends no credentials or scope headers; changing the verified scope discards the result. The flag defaults to off, and the data is outside the shipped asset directory. Business scheduling remains in the Backend fixture; [erp4us#127](https://github.com/erp4us-org/erp4us/issues/127) tracks the owner evidence and authorization still needed for a live capacity read.

### Optional intent pilot — off by default

The client follows the [merged Registry pilot contract at `0852182c`](https://github.com/erp4us-org/erp4us/blob/0852182cdfa7a87557be545a01f1a8eaa343d5ec/docs/development/workspace-intent-pilot.md) ([erp4us#295](https://github.com/erp4us-org/erp4us/pull/295)). **Continue** uses the classic path. Only **Send this question for assistance** can send a complete allowlisted read question (at most 320 UTF-8 bytes) with the original bearer and selected scope headers. Exact reads use `allow_model: false`; supported paraphrases such as `Could you pull up SKU NM-1000 for me?` and `Bitte zeig den Lagerbestand unter 10 Stück.` use `allow_model: true`. Stock requires an explicit selection of the configured in-scope warehouse; only then is its UUID included as `warehouse_id`.

The client checks the response variant, interpretation source, and exact relative evidence path against the requested filter. It decodes the unchanged owner data: SKU answers carry both verified scope IDs; exact-name matches (`matches`/`hasMore`) and stock snapshots (`warehouse_id`, `unit`, `threshold`, `observed_at`, `rows`) are owner-scoped and need not repeat those IDs. Any contradictory scope, wrong filter or malformed result is rejected. An empty recorded stock snapshot, missing stock evidence, and stale stock evidence have separate outcomes. Evidence drill-down checks the current browser credential and scope; the destination still performs its own authorized read.

**Isolated Platform handoff** ([Platform #68](https://github.com/erp4us-org/erp4us-platform/issues/68), [restricted profile #72](https://github.com/erp4us-org/erp4us-platform/issues/72)): default nginx, the development proxy and Compose have no Registry pilot route. The optional [Registry image candidate](https://github.com/erp4us-org/erp4us/blob/21b1b57d5a4d6fa2bff66930161309b688ffc884/docs/development/registry-runtime-candidate.md) is separate from the seven business images. Its isolated image smoke uses HTTP fixtures. The remaining prerequisite is a reviewed profile that connects private ingress to Registry's loopback listener and makes both real owner APIs reachable at literal, nonzero loopback sockets **inside Registry's network namespace**. Compose bridge DNS names cannot satisfy that contract. Before opting in:

1. Select the Registry artifact by source SHA, successful canonical CI run and attempt, artifact ID and digest. Supply the verified issuer JWKS, identity policy, observer approval and Registry MongoDB configuration. Mount the actual owner socket configuration read-only through `ERP4US_WORKSPACE_INTENT_CONFIG`. Use synthetic data and existing scoped grants in an isolated no-egress profile; omit `model` for the deterministic proof. Any separate model proof uses the documented no-upstream loopback fixture. Keep Registry, owner and model listeners private.
2. At the trusted UI ingress, handle only the exact `/v1/workspace/goals` route: pass `POST` to that Registry preserving method, body, bearer, scope headers and response status/`Cache-Control: no-store`; do not log the question or identity headers. Registry implements `POST`, so the ingress must separately answer an unauthenticated `HEAD` with `204`, `Cache-Control: no-store`, and `X-Erp4us-Workspace-Intent-Contract: read-v1` only while the matching Registry route is wired in that profile. Do not attach this marker to catch-all or default routes. The marker identifies route wiring; access and owner/model availability are determined by the actual POST response.
3. Qualify through the browser on the existing reviewed loopback UI/OIDC origin, including exact and assisted DE/EN reads, denial/foreign scope, explicit warehouse, classic fallback and evidence drill-down. Set `workspaceIntentGateway: true` in that profile's public `demo-oidc.json` only for isolated qualification/opt-in. The browser probes the exact same-origin path per send without question, bearer, scope, cookies or referrer, rejects redirects for both methods, and requires the versioned marker before POST. Remove the flag and ingress wiring to roll back; Registry can remove the pilot entirely by dropping `ERP4US_WORKSPACE_INTENT_CONFIG` and restarting.

The real OIDC browser lanes check that **Continue** reads Master Data through the classic goal path while assistance is off and sends no request to `/v1/workspace/goals`. The independent browser fixture path still requires `workspaceIntentFixture: true` and `X-Erp4us-Workspace-Intent-Fixture: 1` on `HEAD`. The flags are mutually exclusive. `tests/workspace-intent-pilot.spec.ts` uses synthetic responses for both client modes. The backend's `tests/integration/workspace_intent.py` exercises the Registry HTTP handler, actual scoped owner reads and a disposable loopback provider. A browser read through Registry still needs the Platform profile above.

## Article search preview

The direct `/search` form also accepts a bare SKU. It shows the interpreted filter, selected organization and links to matching records. The Article search provider landed in [backend #222](https://github.com/erp4us-org/erp4us/pull/222); the dedicated Article lane exercises it on the current reviewed backend pin. No AI or external provider is used.

From **Products**, choose **Find Articles by name** and enter the stored name as-is, with no search phrase. Both entry paths use the same scoped owner read and result view.

When an exact-name answer shows several Articles, choose one of the displayed SKUs or enter `Only SKU NM-1000` / `Nur SKU NM-1000` in the answer's follow-up field. The original filter stays visible. Master Data rechecks access and the exact Article ID; the answer narrows only if the SKU, name and revision still match. Clear the context explicitly or with Escape in the follow-up controls. Editing the original query, changing access context, navigating away or reaching two minutes also discards it.

## Stock below a threshold

The global question and **Check stock below a threshold** (`/stock-threshold`) use the same form. Select the configured warehouse, review the exclusive whole-piece threshold, then check available stock. The answer displays the Inventory snapshot time and exact SKU/material revision. Zero available is a recorded value; physical and held values appear only when supplied together. No recorded balances, recorded balances that do not match, access denial, too many balances, and stale evidence have separate outcomes. Inventory's `503` combines stale, inconsistent and unavailable snapshots, so it cannot identify which one occurred. Where the selected scope also permits Article search, **Find Article by SKU** opens the existing authorized lookup. Any name or record link comes from Master Data; its Article record revision is distinct from the Inventory material revision.

The feature is off by default. In a disposable, reviewed opt-in runtime only, configure the [Inventory owner at the reviewed backend main revision](https://github.com/erp4us-org/erp4us/tree/df0bfa1d991e2208ded5bb0c14be016b715d23e5/services/inventory#proposed-stock-threshold-answer), provision its stock-threshold index, and assign `inventory.stock-threshold.read` in the verified scope. The existing loopback `demo-oidc.json` may then supply `stockThresholdWarehouse` with the exact canonical `tenant_id`, `organization_id`, and `warehouse_id` from that owner configuration. The browser only offers the warehouse if the selected verified grant matches both scope IDs. The existing same-origin Inventory proxy serves the read. Remove the configuration field or revoke the grant to disable it. `tests/stock-threshold.spec.ts` uses browser fixtures; the pinned backend's `tests/integration/inventory.py` contains real MongoDB/HTTP authorization and negative tests.

The opt-in browser check runs both entry paths and a wrong-warehouse denial against the real owners. In the isolated stack at that same backend revision, seed `NM-1000/A` with zero available and physical pieces, `NM-EXACT` with ten pieces in scope, and `NM-FOREIGN` with zero pieces in another organization. Use an otherwise unused `127.0.0.1:4200`, point `ERP4US_PORT` and `ERP4US_INVENTORY_PORT` at the local owners, and supply a valid synthetic bearer and scope IDs via `ERP4US_STOCK_THRESHOLD_TEST_TOKEN`, `ERP4US_STOCK_THRESHOLD_TEST_TENANT`, `ERP4US_STOCK_THRESHOLD_TEST_ORGANIZATION`, and `ERP4US_STOCK_THRESHOLD_TEST_WAREHOUSE`. Run `ERP4US_STOCK_THRESHOLD_E2E=1 npm run test:e2e -- tests/stock-threshold-live.spec.ts`. The test supplies opt-in metadata and a synthetic sign-in provider. The session and stock responses come from the backend.

## Frozen material shortages

Open **Explain material shortages** from a saved plan on the Sales line reservation page, from the links below the workspace goal, at `/material-shortages`, or through the workspace goal itself. The read requires `inventory.material-plan.read` and `manufacturing.plan.read` in the selected organization. The frozen plan shows required, held and missing quantities once per uncovered component. Its first affected path starts open; expand assembly branches with Tab and Enter or Space, or use **Read paths in order** for the same paths as ordered lists. Branches point to the same component quantities. If the owner could not supply paths, the historical quantities remain visible. Source details disclose the Inventory plan ID, Sales confirmation event, pinned revision and netting time. When reservation read is available, the result links back to the source plan.

The historical read is from [erp4us#244](https://github.com/erp4us-org/erp4us/pull/244). The pinned Manufacturing/Sales/Procurement lane reads the saved synthetic NovaMotion plan through that Inventory endpoint. The separate current allocation GET is from [erp4us#246](https://github.com/erp4us-org/erp4us/pull/246), merged at `7d8afb612f445fd2fd49ec3f032a28e6badd89d6`. It requires `inventory.material-plan.read` and `inventory.production-readiness.read`, an Inventory build with `preview-execution-proof`, and `ERP4US_PREVIEW_EXECUTION=1` in the configured execution scope and warehouse. The standard UI lane builds only the receiving proof and cannot prove that combination.

The same explanation shows **Observed current allocation** separately from the frozen quantities. A snapshot identifies the Inventory source, exact plan, pinned revision and observation time. After six end plates are received and allocated, the synthetic owner proof reports 20 required / 14 held / 6 missing alongside the unchanged historical 20 requested / 8 reserved / 12 uncovered. If Inventory can no longer verify a waiting reservation, lacks the stored structure, or has recorded execution, the UI keeps the historical evidence and displays the reason without current quantities. `tests/material-shortages.spec.ts` uses browser fixtures for this behavior.

Platform follow-up: qualify an isolated execution runtime with the exact Inventory revision, route the GET to that owner and verify the existing grants, warehouse and browser read, including the changed quantities after receipt. Only then set `currentLeafAllocation: true` in that runtime's existing `demo-oidc.json`; the field defaults to off and does not change sign-in or grants. No shipped runtime sets it. The standard compatibility lane covers only the historical read. Follow [erp4us#126](https://github.com/erp4us-org/erp4us/issues/126) for plan-wide evidence after execution posts. Neither read takes action or establishes build readiness.

### Procurement issuance and delivery evidence

The [Procurement v1 contract at `a6e4f11b1cd0b8ca917ea9d7507efbb330182b26`](https://github.com/erp4us-org/erp4us/blob/a6e4f11b1cd0b8ca917ea9d7507efbb330182b26/contracts/openapi/procurement-v1.yaml) ([erp4us#255](https://github.com/erp4us-org/erp4us/pull/255)) defines `getPreviewExpectedPurchaseSupply`: `GET /v1/procurement/proposals/by-plan/{plan_id}/purchase-orders/expected-supply?sku=...`. The owner requires `procurement.purchase-order.read` for the verified tenant and organization; the exact SKU is the only filter. No warehouse mapping exists. Each distinct issued order/line tuple provides immutable ordered pieces (`EA`), optional material revision, and either a recorded supplier date with recording time and revision or an explicit unknown date. The batch identifies the source and provides issuance and observation times. An empty `lines` array means no matching issued line in this batch; HTTP 404 means no issued batch for this plan in the authorized scope. Neither proves zero open supply.

The pinned contract always returns `balance_status: unavailable` and `outstanding_pieces: null`. Receipts and cancellation/closure are outside this evidence (see [erp4us#257](https://github.com/erp4us-org/erp4us/issues/257)). Issued pieces and dates do not adjust the historical uncovered or observed missing quantities, and the Procurement observation is independent of the Inventory snapshot.

In either entry path, **Check purchase evidence** is available under **Expected supply** for each verified shortage when the runtime and scoped read grant allow it. It reads once per activation for that SKU, regardless of how many assembly paths share it. The Inventory leaf has no material revision, so the result excludes revision-specific lines and identifies when those are the only matches. Each matching line shows its issued quantity and recorded or unknown supplier date. Expand the line or batch details for exact references and source timestamps. The UI rejects malformed or mismatched evidence, and distinguishes denied access, an observation older than the plan or issuance, owner unavailability, and an unexpected partial HTTP response.

For a planner checking the dates, expand an **Issued line references** entry and choose **Check recorded delivery dates**. The scoped [Procurement v2 line GET at `cfb16754`](https://github.com/erp4us-org/erp4us/blob/cfb16754ef3386bef893c62d5a461387fc51f18f/contracts/openapi/procurement-v2.yaml#L45-L72) uses the exact plan, purchase order and line IDs returned by the owner. It adds the original requested date and the verified recording actor and terms revision, or an explicit unknown when no request was recorded. The current confirmation revision and date must agree with the v1 observation before the two reads are shown together. If they differ, check purchase evidence again to refresh the snapshot. **Review delivery dates** opens the existing review for the same tuple, with no preview or write on navigation.

The verified relation is from the exact Inventory plan and unrevisioned EA shortage to an issued line in that plan's Procurement batch. Purchases for another plan and ad hoc purchases of the same SKU are outside that relation. The evidence does not establish a promised customer date, an accepted receipt, a reservation or readiness.

Live activation requires reviewed isolated Platform proof against a compatible build of the pinned Procurement owner, with the exact route, existing verified grants, and both browser entry paths. Only then set `purchaseSupplyEvidence: true` in the qualified runtime's existing `demo-oidc.json`. The flag defaults to off, changes no grants, and can be removed to disable the read. No shipped runtime enables it. Browser fixtures prove UI behavior only.

#### Committed receipt checkpoint — browser fixture only

**Received supply** remains unknown in shipped runtimes. The [Inventory v1 contract at the compatibility pin](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/inventory-v1.yaml#L357-L386) defines `getPreviewPurchaseReceiptCheckpoint`: `GET /v1/inventory/reservations/{order_id}/{line_id}/material-plan/purchase-orders/{purchase_order_id}/lines/{purchase_line_id}/receipts/checkpoint`. It returns accepted pieces through a committed sequence in one complete Inventory snapshot, including `0` only for an attested empty history. The observation time describes the read; it is not a freshness watermark for the current purchase balance.

The browser fixture in `tests/material-shortages.spec.ts` uses the exact linked line from **Expected supply** in both entry paths. In addition to `purchaseSupplyEvidence`, the intercepted loopback config sets `purchaseReceiptCheckpointFixture: true`. Only an exact, credentialless `HEAD` returning `204` with `X-Erp4us-Purchase-Receipt-Checkpoint-Fixture: 1` allows the scoped GET; a successful GET must carry the same fixture marker. This marker is test-only. The UI shows the recorded quantity, sequence and observation time alongside immutable issuance. A regressing sequence or observation for the same linked line in the open result, an observation predating the frozen plan or issuance, and incomplete or mismatched evidence leave the accepted quantity unknown. Twelve issued and eight accepted establish no numeric outstanding balance; they do not adjust shortages or holds. The [Procurement lifecycle proof from #268](https://github.com/erp4us-org/erp4us/blob/b39879fa43811dc67276e3491752617191713e6d/contracts/openapi/procurement-v1.yaml#L448-L474) can attest synthetic closure or cancellation only. The shortage view does not read or treat that attestation as an operational state.

Before any live activation, qualify the exact same-origin Inventory GET in an isolated runtime with `preview-receiving-proof`, `ERP4US_INVENTORY_RECEIVING_PROOF=1`, and Inventory's trusted Procurement receipt-source peer. Verify that one actor in the same selected tenant and organization has the existing shortage and issued-line reads plus `inventory.purchase-receipt.read` and `procurement.purchase-order.receipt-source.read`, and is eligible for the bound Procurement receipt source. The pinned real-OIDC receiving profile opts in to the Inventory proof for its receipt tests, but its receiver role lacks `manufacturing.plan.read` and `procurement.purchase-order.read`; the standard app profile does not enable the receiving proof route. [SDK #82](https://github.com/erp4us-org/erp4us-sdk/pull/82) verified the owner contracts with a disposable receipt-source peer, not the deployed connection. This UI change adds no live activation or grants. [erp4us#257](https://github.com/erp4us-org/erp4us/issues/257) owns operational lifecycle and current balance.

## Manual purchase draft preview

Buyers with `procurement.manual-draft.write` can open **Prepare a purchase draft** below the workspace goal or at `/purchase-drafts`. With `master-data.article.read`, try “Order 20 new input sockets for the machine” or “Bestelle 20 neue Eingangsbuchsen für die Maschine”, using the exact Article name in the selected organization. Procurement interprets the request, resolves Article evidence and returns a preview. An explicit unverified description is also available for purchases without an Article.

Review the line and unresolved supplier and price before choosing **Save draft**. The preview creates no record, and saving creates a non-binding draft. With `procurement.manual-draft.read`, the saved draft can be reopened by its link. The Manufacturing/Sales/Procurement compatibility lane runs `tests/manual-purchase-live.spec.ts` against the pinned owners; `tests/manual-purchase.spec.ts` uses browser fixtures.

## Requested delivery dates in planned purchases

On the Sales line reservation page, open **Draft purchase terms**. The scoped [Procurement v2 terms GET](https://github.com/erp4us-org/erp4us/blob/8a4e0c15dfb205e547fd6530769a40a1453aed0b/contracts/openapi/procurement-v2.yaml#L9-L40) returns the saved revision, supplier and price snapshots, and the requested calendar date, recording actor and source terms revision (or an explicitly unrecorded date) for each exact SKU and material revision. To set a buyer request, first save the supplier and price for each row, then enter a date such as March 12, 2027 on the verified saved row.

With the existing scoped terms-write and partner-read grants, **Save draft purchase terms** explicitly sends a revision-checked v1 command. Blank or unchanged date fields are omitted, so they keep the previous request and provenance or stay undated. A conflict requires another read and review. For an unknown outcome, the retry reuses the same command in the current view and access context. After acknowledgement the UI verifies the saved revision via v2; retrying that verification only reads. Denied or unavailable evidence prevents editing. Approval and issuance are separate actions.

The buyer-date contract landed in [Procurement #283](https://github.com/erp4us-org/erp4us/pull/283). The Manufacturing/Sales/Procurement lane records the buyer date through the browser before explicit approval, issuance and supplier confirmation. The real OIDC lane records and reopens the date with a signed-in buyer. The fixture suite covers same-SKU revision neighbors, omission, denial, conflict and exact retry. Route both Procurement API versions to the same owner; roll back the UI and compatibility pins together for a runtime that lacks this v2 GET.

After issuance, **Review delivery dates** on a purchase line opens the existing supplier-confirmation review with the plan, purchase order and line IDs prefilled. The buyer supplies the supplier code, acknowledged quantity and confirmed date. Navigation makes no owner call to preview or change the confirmation; the explicit preview reads verified v2 evidence for the matched line, including an unknown request where the owner confirms none was recorded.

## Supplier-confirmed delivery dates

Open **Supplier confirmation date** from the links below the workspace goal, an issued purchase batch, or `/supplier-confirmations`. With `procurement.purchase-order.read`, enter the plan ID and choose how to provide the confirmation. Paste the five labeled fields as shown in the form, or enter the supplier code, purchase order and line IDs, whole-piece quantity and date directly for a phone acknowledgment. Both paths use the same [Procurement v2 contract](https://github.com/erp4us-org/erp4us/blob/b0c8607ccbbe1510b5e8d6cf12c4b2401a0283a6/contracts/openapi/procurement-v2.yaml): the scoped read-only preview and, for an exact match, the scoped line GET. Compare the buyer's requested, currently confirmed, and proposed dates separately. A proposal of 2027-03-17 is five calendar days later than a request for 2027-03-12. Open the source details for the verified recording actor and terms revision. An unrecorded request or unavailable proposal date is shown as unknown.

The review identifies pasted or user-entered evidence without authenticating the supplier. Procurement v1 stores the original pasted excerpt or the five labeled lines generated from direct fields; v1 has no separate source-mode field. With the additional `procurement.purchase-order.confirmation.write` grant, explicitly confirm a reviewed date when the quantity agrees and the evidence is complete. A conflict requires another read and review. For an unknown outcome, retry the same change in the current access context; the retry uses the original command and evidence. Procurement preserves the original issued snapshot.

Route `/v2/procurement/**` and `/v1/procurement/**` on the same origin to the Procurement owner. The review requires v2; a denied, unavailable, malformed, or missing v2 response stops the review. The development proxy routes both versions to the same loopback owner. Roll back the UI and backend pins together if returning to a v1-only runtime.

The Manufacturing/Sales/Procurement lane extends its synthetic NovaMotion sales-to-procurement scenario for the contract from [backend #275](https://github.com/erp4us-org/erp4us/pull/275): save a requested date in terms, approve and issue the purchase, preview without changing owner state, explicitly record the date and replay the v1 command, then verify the original request and issuance are unchanged. Exact identity artifact qualification from [backend #279](https://github.com/erp4us-org/erp4us/pull/279) remains required for both real OIDC lanes. `tests/supplier-confirmation.spec.ts` covers browser fixtures, including comparison, failure and retry paths.

Run the [buyer confirmation pilot](docs/buyer-confirmation-pilot.md) to compare the existing entry paths and inspect per-scenario browser fixture measurements.

### Supplier commitment evidence — browser fixture only

After a confirmation preview matches an issued line, **Check recorded commitments** compares the original buyer request with the first and latest recorded supplier commitments for that line. Recording provenance shows the request's original terms revision and actor, plus each commitment's revision, buyer, recording command and UTC recording time. The owner reports **Delivery reliability: Unknown**: it has neither an effective accepted-receipt timeline through a historical cutoff nor a business-day cutoff rule. The read provides no fulfillment quantities, percentages or overdue/open status. See [ERP4US #124](https://github.com/erp4us-org/erp4us/issues/124).

[Procurement v2.1 at `7c48232f` (Backend #334)](https://github.com/erp4us-org/erp4us/blob/7c48232ff91c481938a4bb060e7405a3a1769ad5/contracts/openapi/procurement-v2.yaml) defines `GET /v2/procurement/proposals/by-plan/{plan_id}/purchase-orders/{purchase_order_id}/lines/{purchase_line_id}/delivery-reliability` with the existing `procurement.purchase-order.read` grant and no query parameters. The alpha compatibility pin `ca5dd67427c47979666f21918966fcad0c78661d` has no such route. The contract does not echo the tenant or organization: the owner scopes the read using the verified bearer and both selectors. The client discards responses after a scope change and requires the exact plan and immutable line, original request, and latest confirmation revision and date to agree with the verified review. A changed confirmation requires a fresh preview.

The browser suite intercepts loopback `demo-oidc.json` with `deliveryReliabilityFixture: true`. An exact credentialless `HEAD` must return `204` with `X-Erp4us-Delivery-Reliability-Fixture: 1` before the scoped GET; a successful GET must carry the same marker. Removing the config disables the action. No shipped profile or owner supplies this fixture opt-in. The existing alpha read and apply workflow remains available with its current pin.

### Joined receipt timing — isolated opt-in

After matching the issued line in the supplier confirmation review, **Check commitments and receipt timing** compares the first and latest supplier promises with the Inventory posting snapshot. Each lot distinguishes receiver-attested physical acceptance from its ERP posting time. A legacy lot keeps its posting but the physical acceptance is unknown. A verified empty snapshot means no recorded postings at the observation time. For a `null` snapshot, the owner supplies no reason; the UI preserves verified commitments and shows receipt timing as unknown. The read supplies no score, historical cutoff, fulfillment or current open balance.

[Backend #338 at `6b364046`](https://github.com/erp4us-org/erp4us/blob/6b364046920b13f52d7942573598829b6bd9b4dc/contracts/openapi/procurement-v2.yaml) keeps the v2.1 read and adds an exact same-origin `GET …/delivery-reliability/receipt-timing` with no query parameters. The client sends the original bearer and selected tenant and organization; Procurement forwards them to Inventory. The action requires all three existing grants in that scope: `procurement.purchase-order.read`, `inventory.purchase-receipt.read`, and `procurement.purchase-order.receipt-source.read`. Owners still enforce scope and issuance separation. [SDK #92](https://github.com/erp4us-org/erp4us-sdk/pull/92) checks the original bodies against both owner schemas independently.

The `pinned-receipt-timing` CI lane runs the Backend #338 owner proof and then opens the same seeded lines in a browser using a disposable signed reader. Session, review and joined responses come from the pinned owners; the test only supplies the public opt-in. Run the same proof with `bash scripts/rehearsal/receipt-timing.sh "$BACKEND_CHECKOUT"` after the standalone setup. Use a fresh checkout of that exact SHA under `$TMPDIR`, unused loopback ports (including UI port 4200), and a disposable Docker project. The script tears down its Compose project and volumes.

Only a reviewed, isolated preview runtime with both owners qualified may set `purchaseReceiptTiming: true` in its existing loopback `demo-oidc.json`. The Procurement owner must set `ERP4US_PROCUREMENT_RECEIPT_TIMING_PROOF=1`; Inventory needs the `preview-receiving-proof` build, `ERP4US_INVENTORY_RECEIVING_PROOF=1` and the trusted receipt-source connection. No shipped profile opts in. Remove the public flag to disable the UI action; the classic workflow and v2.1 fixture remain available.

## UI patterns

| Pattern | Example | Usage |
|---|---|---|
| Page frame | `/products` | Use `erp-page-heading` with translated title, summary and typed breadcrumb keys. Project toolbar links and buttons. |
| Buttons, controls and fields | `/products/new` | Use native buttons, selects and inputs. Use `.button` for action links, `.primary` for the one primary action, and give decorative Lucide icons `aria-hidden`. Pair inputs with labels, required state and error descriptions. |
| Forms and sections | `/products/new` | Use typed Reactive Forms, explicit fieldsets and legends. `erp-feedback` provides a text status; return focus to the invalid field and preserve form data on service errors. |
| Lookup, empty and error states | `/products` and `/products/:id` | Use `erp-section` and `erp-feedback`. Treat unsupported lists differently from real empty results. `ListQuery` and `ListPage` are extension contracts, not an implemented data grid. |
| Dense tables | `/sales/orders` | Project a native table into `erp-table-scroll`. Use the visible heading to label the table and its scroll region, preserve row and column headers, and set minimum widths where values need room. The scroll hint and extra tab stop appear only when the table overflows. |
| Entity details | `/products/:id` | Use the page frame and an `erp-section` with a definition list for read-only properties. Keep revision separate from the business identifier. Do not invent lifecycle or tabs when no service data supports them. |
| Contextual panel | **View help** in the Products area | Register an ID, localized title and approved component; choose it through route metadata. Add permission requirements when the service/session interface exists. The panel stacks instead of overlaying small screens. |

## Design and locale

Canonical assets and tokens live in [`public/brand`](public/brand). Inter and JetBrains Mono (SIL Open Font License) are bundled locally for the initial Latin locales. Site CSS may use the system fallback. Use `--ink`/`--muted` on surfaces, `--on-accent` on a primary fill, and `--edge-strong` for control boundaries. Don't use the decorative `--edge` as the only control boundary. The adjusted light primary and muted text improve contrast; semantic colors always accompany text or an accessible label. Breakpoints are 760px for navigation and 1080px for the contextual panel, expressed in media queries because CSS custom properties cannot be used there. Use logical properties and test long strings.

Keep new strings in `src/messages.ts`; English is the source and fallback and German must provide the same keys. For new business formats pass the locale to `Intl`, with explicit currency and time zone where relevant; money and quantities are exact strings on the wire. Share only public resources with optional localization tooling. No translation or AI provider is used at runtime.

Storybook can help validate interactive component variants independently once a second module needs shared complex controls. For now the runnable routes and Playwright baselines cover actual use without a second build pipeline. Defer autocomplete, dates/decimal/currency widgets, tabs, dialogs, grids, timelines and other complex patterns until they have an API-backed consumer. Prefer native controls or CDK primitives when they arrive.

## Visual tests

Playwright compares [Linux Chromium baselines](tests/shell.spec.ts-snapshots/) for the light workspace, scoped preferences, dark desktop and light mobile Products pages, and the mobile notification drawer. These are synthetic browser fixtures. The same suite exercises axe, keyboard focus, reflow and a persistent footer while the page scrolls. Run in the pinned Node version. Review intentional visual changes with `npx playwright test tests/shell.spec.ts --update-snapshots` on Linux. Automated rules do not certify WCAG conformance.

## Website walkthrough recordings

From a clean checkout of the revision to record, use Node from `.nvmrc`. On Linux, install the Playwright browser and system dependencies, then run:

```sh
npm ci
npx playwright install --with-deps chromium
npx playwright test --config playwright.walkthrough.config.ts
```

The recorder starts the actual Angular app on `127.0.0.1:14219` and refuses to reuse an existing server. It uses a fresh English, light-mode Chromium context at 1280×800 and fixed synthetic browser fixtures. Session setup runs off-camera; no backend, identity provider, account or customer data is needed. Use the same Node, Playwright and OS for comparable rendering; timing, generated draft IDs and encoding can still vary.

Each successful capture under `dist/walkthrough/` contains:

- `walkthrough.webm`: silent WebM with on-screen English captions; no conversion needed.
- `poster.png`: the scoped search result or reviewed purchase preview.
- `transcript.md`: the caption text in viewing order.
- `provenance.json`: scenario version, Git commit, UTC recording date, browser, viewport and locale.

Each recording run replaces the previous output under `dist/walkthrough/`. The committed captures and media metadata are in [`docs/demo-recordings/`](docs/demo-recordings/):

- [`global-article-search-v1`](docs/demo-recordings/global-article-search-v1) shows an exact-SKU search and opens the synthetic NovaMotion Article.
- [`manual-purchase-draft-v1`](docs/demo-recordings/manual-purchase-draft-v1) shows the natural-language workflow from [UI #16](https://github.com/erp4us-org/erp4us-ui/issues/16): preview, explicitly save a non-binding draft, and reopen it. The fixture accepts only the expected preview, save and reopen requests; no purchase is issued.

The [Platform scenario inventory (#19, delivered by #20)](https://github.com/erp4us-org/erp4us-platform/pull/20) tracks separate live owner evidence. These captures demonstrate Angular behavior against browser fixtures. Recording does not publish artifacts; website integration is tracked in [Pages #20](https://github.com/erp4us-org/erp4us-org.github.io/issues/20) and [draft PR #21](https://github.com/erp4us-org/erp4us-org.github.io/pull/21).

## Contributing and license

Follow [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [GOVERNANCE.md](GOVERNANCE.md), including the DCO and required CI gates. Use [the central issue tracker](https://github.com/erp4us-org/erp4us/issues) for strategic requirements and link component implementation issues. Code is licensed under [Apache-2.0](LICENSE); bundled assets retain their respective notices and licenses. Report vulnerabilities according to [SECURITY.md](SECURITY.md).
