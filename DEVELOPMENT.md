# Workspace development reference

The Angular workspace of [ERP4US](https://erp4us.org), including navigation, user-facing business workflows, design system, localization and browser tests. Business data, authorization and business rules remain owned by backend services; the browser consumes their published contracts and must not invent domain behavior.

For current navigation, start with the [quick start](README.md) and
[Workspace patterns](docs/design/README.md). This reference retains the
integration profiles, compatibility constraints and historical rehearsals.
Names and walkthroughs for older service pins describe those revisions.
Use synthetic data and a disposable local environment.

## Repository map

- [erp4us](https://github.com/erp4us-org/erp4us): business services, domain contracts, architecture, requirements and central roadmap.
- [erp4us-sdk](https://github.com/erp4us-org/erp4us-sdk): technical messaging/identity libraries and shared protocol compatibility; not a direct Angular dependency.
- [erp4us-platform](https://github.com/erp4us-org/erp4us-platform): installation, runtime orchestration, cross-service integration and lifecycle tooling.
- [Project website](https://erp4us.org).

## Mock-first UI development

Use the real Angular application with the development-only, in-memory NovaMotion
simulator for local feature work and visual review:

```sh
npm ci --cache "$TMPDIR/npm-cache"
npm run start:mock
```

Open `http://127.0.0.1:4200/local-access` to start the mock sign-in.
The simulated provider completes the existing callback without an account or
password. The **NovaMotion simulation** link opens the scenario controls. Select
a scenario and choose **Apply and reset** to reseed records; then repeat the
read or reload the page. Stop the server with Ctrl+C.

Access tokens stay in memory. After a reload in the same tab, the Workspace
asks the provider for a silent sign-in (`prompt=none`) and returns to the same
page while the provider session lasts; otherwise it returns signed out. Only a
non-secret, tab-scoped hint is kept in `sessionStorage`. Signing out, the access
page and a bookmark opened in a new tab never sign in silently.

Try `motor`, `Find sales orders SO-00000001`, `Which items have fewer than 10
pieces available?`, **Purchase orders**, switching companies and opening and
closing the assistant. The assistant fixture answers its example question
about Articles containing `motor`; it makes no model calls. Rename an Article
to exercise a reversible, in-memory write. Scenarios include an empty data set,
800 ms latency on owner requests, denial, write conflict and unavailability.
Unknown or unsupported operations return an explicit error. Quotation
`SQ-00000005` has several lines with line and document discounts and opens a
synthetic PDF; edit a draft quotation line by line. Open
**Notifications** to see a synthetic shortage alert, advance your personal
state and open the exact frozen Inventory evidence.
Enter `Find BOMs packaging` and open `NM-PACKER/A` to review the design
hierarchy, gross totals and usage paths. The simulation includes a draft for
layout review; perform draft writes in the isolated owner rehearsal below.
Open **Administration → AI & Models** to try saving or disabling assistant
routes in memory. The `model-review` scenario retains a retired saved profile
with routing off, so you can review it and choose a compatible replacement.
See the [desktop and mobile walkthrough](docs/ui-evidence/268/README.md).
Order `SO-00000009` shipped in full: its **Supply** panel reads **Fulfilled**
with the ordered and shipped quantities. Send its order confirmation or its
delivery note to the customer; the mail and the customer's order show as the
conversation at the order. The `sales-role` scenario signs in with the
standard sales role only, which quotes catalog articles by article number.
In `article-versions`, open `NM-ENDPLATE` and switch between **Versions**
and **History**. History shows the inspection hold and its resolution, not
the draft design change. Hide **Drawing** in the version list to check that
**Release** stays on the draft row.
Open `NM-MOTOR-48` from **Articles** and select **Files**: it shows a
synthetic datasheet and a test log that is also linked to `NM-MOTOR-24`. Drop
synthetic files to publish them, add a version, edit details or link a document
to another Article. Enter `Find documents` or open **Documents** to filter all
readable documents. Purchase order `PO-00000001` and its supplier show a
synthetic order confirmation e-mail, offered only as a download; the simulated
user may read but not attach there. Publishing, links and downloads use
in-memory data in this simulator. The earlier [Article documents walkthrough](docs/ui-evidence/270/README.md)
shows the previous single-PDF flow.
Select **partial-fulfillment** in **NovaMotion simulation**, apply the reset,
return to Workspace and sign in. Browse **Sales orders** for both order kinds
or enter `SO-00000272` in the shared Workspace search to find the partial order
([desktop and mobile lookup](docs/ui-evidence/276/README.md)). The
[partial shipment walkthrough](docs/ui-evidence/272/README.md) starts with
6 EA in the shipping warehouse for a 10 EA line and 3 EA for a second line.
Select **kanban** to operate the managed ferrule replenishment point.
Open its link in the scenario controls, sign in, and review an empty-container
signal. Then select both current bin snapshots and post the reviewed refill.
See the [Kanban walkthrough](docs/ui-evidence/278/README.md).
Select **stock-runs** to rehearse standalone production from released BOMs.
Open **Manufacturing → Stockable production runs**, then record and separately
post the two batches in the [stock run walkthrough](docs/ui-evidence/280/README.md).
In the same scenario, open the **WORKSHOP** warehouse and use **Stock counts**
to count `RAW-BAR` at `CELL-01`: the count records no stock, and a discrepancy
is posted only as a separate, reviewed adjustment.

Open **Finance → Open items** for receivables and payables with their
aging, and **Export for the tax advisor** to export last month: that period
was exported before, so choose whether only new invoices or all of them are
exported again, then download the synthetic ZIP or CSV. Nothing is booked.

The simulator uses the [pinned owner contracts](https://github.com/erp4us-org/erp4us/tree/caeac7e205d9995e9ab44654e4de652f9b8eba4c/contracts/openapi),
the [assistant wire format](https://github.com/erp4us-org/erp4us/blob/c0bc426ca01952733c1ad91529abfbee16a58698/docs/development/workspace-intent-pilot.md#model-assisted-read-only-assistant-assistant_v1-516)
and the [Registry notification contract](https://github.com/erp4us-org/erp4us/blob/151c6af6b83309039ddabef34b4cb0245cc50cf9/contracts/openapi/registry-workspace-notifications-v1.yaml).
Its isolated build configuration is used only by `start:mock`; standard
`npm start`, `npm run build` and the static image retain the real integration
profiles. Mock behavior establishes UI presentation and interaction only.

For the shared header and reference views, run the focused browser fixtures:

```sh
npx playwright install chromium
npm run test:e2e -- tests/shell.spec.ts tests/shell-health.spec.ts tests/workspace-goal.spec.ts tests/workspace-assistant.spec.ts tests/article-catalog.spec.ts tests/sales-table.spec.ts
```

Stop `start:mock` first: these tests use their own Playwright scenarios on the
standard application profile. For visual review use `start:mock` and the
[running-app walkthrough](docs/ui-evidence/261/README.md).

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

### CI scope during development

Pull requests run the fast gate: `quality-gate` (static checks, build and a
browser smoke set) and `backend-compatibility-gate` (static runtime image,
smoke fixtures on that image and a vulnerability scan). The complete fixture
suite, the pinned-owner lanes (`pinned-*`), the backend image matrix with real
OIDC and the runtime candidate for promotion run nightly and on demand through
**Run workflow**. Nightly failures do not block merges; fix or retire them when
the related screen changes.

## Pinned backend integration (transition)

For local development, follow the [backend synthetic quickstart](https://github.com/erp4us-org/erp4us#run-the-first-slice), then run `npm start` from this repository with the loopback proxy targeting the disposable backend. The legacy integration helpers expect backend fixtures next to the UI; use a separate disposable checkout of the matching pinned backend rather than modifying the original source tree.

Two required CI checks cover different scopes:

| Check                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quality-gate`               | Standalone lint, formatter ratchet, typecheck, audit, build and fixture browser tests; real Article, partner and Inventory workspace proof, plus opt-in receipt timing, BOM revisions and supplier quotes against their exact backend pins.                                                                                                                                                                              |
| `backend-compatibility-gate` | Verifies the seven published standard service images of the pin once per complete attempt and binds them by digest. Runs the Manufacturing/Sales/Procurement and real OIDC browser lanes with both the source server and the same-attempt static UI image. The real OIDC lanes separately verify and pull the pinned identity artifact. The exact static UI image also runs the two HTTPS profiles, routing smoke, browser fixtures and advisory scan. |

The standard compatibility lanes pull the seven standard runtime images that Backend main published for `67df1e078463d23f984828bdbb4d7b40490836af` ([publication, attempt 2](https://github.com/erp4us-org/erp4us/actions/runs/49522120988/attempts/2)), bound by digest and verified against their build provenance from the Backend publish workflow. Alpha.3 remains bound to Backend `4112be9042d7c22f4c669965d150d5b07f636cfd` ([canonical main CI, attempt 1](https://github.com/erp4us-org/erp4us/actions/runs/48636991501/attempts/1), [GHCR publication receipt `16457760726`](https://github.com/erp4us-org/erp4us/actions/runs/48648688387/artifacts/16457760726)) through its reviewed promotion record. The Article browser lane builds a separate development pin for the classified catalog below. The receipt-timing lane qualifies a separate opt-in proof build. The catalog still contains seven standard images and lists Registry separately as optional. For Alpha.3 intake, see [Backend #471](https://github.com/erp4us-org/erp4us/issues/471) and [Platform #167](https://github.com/erp4us-org/erp4us-platform/issues/167). The earlier published selections below remain bound to their original evidence for `ca5dd67427c47979666f21918966fcad0c78661d` ([canonical main CI, attempt 1](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/attempts/1)):

| Runtime evidence                | Reviewed source and artifact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard backend OCI bundle     | [Artifact `16068847094`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/artifacts/16068847094), backend main attempt 1. This is separate from the images built and reused within each UI CI attempt.                                                                                                                                                                                                                                                                                            |
| Optional Registry OCI candidate | [Artifact `16066669325`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/artifacts/16066669325), same backend main attempt, Linux amd64 manifest `sha256:de3d22f4d7a9dc7d6e40b1c39c5f512d3399cad31f66410a768ab06cfe007094`.                                                                                                                                                                                                                                                                      |
| Published backend images        | [Owner receipt `16081301031`](https://github.com/erp4us-org/erp4us/actions/runs/47866696370/artifacts/16081301031) records digest readback for the seven standard roles and optional Registry from `ca5dd674`.                                                                                                                                                                                                                                                                                                 |
| Keycloak OCI image              | Unchanged source `014ce2eae7cfba52aae415027e45597f6591be14`, `ghcr.io/erp4us-org/preview-keycloak@sha256:6516ee25d7eb95cc6eaf222eace815333314d8f52ddae74fcbcaf7d6d1cd9520`.                                                                                                                                                                                                                                                                                                                                    |
| Published static Workspace UI   | [Publication receipt `16094225425`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47893645198/artifacts/16094225425) binds [candidate `16087910818`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/artifacts/16087910818) at UI main `06f97616fc6333ec05444855abc4345b6cb1e088` to the immutable image qualified with `ca5dd67427c47979666f21918966fcad0c78661d`. See the [restricted demo checklist](docs/ui-evidence/87/restricted-acceptance.md) for product smoke prerequisites. |

See [UI CI](.github/workflows/ci.yml), [backend compatibility](.github/workflows/backend-compatibility.yml), and the [rehearsal script](scripts/rehearsal/backend-compatibility.sh). The earlier [UI CI](https://github.com/erp4us-org/erp4us-ui/actions/runs/47409312309) and [compatibility](https://github.com/erp4us-org/erp4us-ui/actions/runs/47409312329) runs passed on UI main `ca21e197a13809173344dc2e898d57275990e5b6` with the source pins in those runs, including the locked external SDK adoption. The separate [Platform live rehearsal](https://github.com/erp4us-org/erp4us-platform/actions/runs/47418376464) passed against this UI main revision and backend main `1c05ca999d63525412cbae7235f829e21c14c5ac`. The fixture-only job does not build backend services; the current live gates still build pinned backend source. Artifact-only integration against independently published business service images and the final distribution remain open under [#144](https://github.com/erp4us-org/erp4us/issues/144). This does not block development in the standalone UI.

## Static UI runtime candidate (Linux amd64)

The [Dockerfile](Dockerfile) builds Angular with the Node pin and `npm ci`; only browser build output and the nginx configuration are added to the non-root runtime. `/healthz` checks the UI listener; check each backend owner separately. The [Compose service](runtime/compose.yaml) publishes HTTP on `127.0.0.1:4200`, uses a read-only filesystem with temporary scratch space, and expects these owner DNS names and ports on its Compose network:

| Same-origin API                                                     | Upstream             |
| ------------------------------------------------------------------- | -------------------- |
| `/v1/admin/**`                                                      | `diagnostics:8091`   |
| `/v1/sales/**`                                                      | `sales:8092`         |
| `/v1/inventory/**`                                                  | `inventory:8093`     |
| `/v1/procurement/**`, `/v2/procurement/**`                          | `procurement:8094`   |
| `/v1/manufacturing/**`                                              | `manufacturing:8090` |
| `/v1/documents/**`                                                  | `documents:8100`     |
| Other `/v1/**`, including `/v1/session` and `/v1/classification/**` | `master-data:8080`   |

Methods, paths, query strings and bearer headers go to the owners. Other versioned API paths return 404. Deep links and `/auth/callback` load the Angular shell; missing assets and owner errors retain their HTTP status.

For sign-in, add [the OIDC overlay](runtime/compose.oidc.yaml) and set `ERP4US_UI_PUBLIC_OIDC_FILE` to the absolute path of the administrator-owned public JSON file. The same image uses either [the HTTPS installation contract](docs/workspace-https-runtime.md) or one of the explicit loopback development profiles. The pinned preview identity helper still produces `{"issuer":"https://127.0.0.1:9443/realms/erp4us-preview","clientId":"erp4us-workspace"}` for `http://127.0.0.1:4200`. The mount is read-only and the response is non-cacheable. Leave the overlay out for a 404 and no OIDC sign-in. Never mount the identity configuration directory, private keys or credentials.

For local smoke on a disposable daemon, install the browser tooling from the standalone checks, select the disposable `COMPOSE_PROJECT_NAME`, and run:

```sh
docker build --platform linux/amd64 --tag erp4us-ui-runtime:local .
ERP4US_UI_RUNTIME_IMAGE=erp4us-ui-runtime:local bash scripts/rehearsal/static-runtime.sh
```

The script tests the image, deep links, API ownership, forwarding, denials, owner outages and the mounted public file, and runs the existing browser fixtures. It removes its Compose project and volumes on exit. The hosted live lanes separately prove the real Keycloak login/callback and pinned business flows. Use `npm start` for the source fallback; the development proxy still targets loopback.

Hosted CI builds one OCI archive and uses it for the static browser lanes. The archive carries the Linux amd64 manifest digest, source commit, archive checksum, SPDX SBOM and BuildKit provenance; the scan report identifies the same image and gates on fixable HIGH and CRITICAL findings. The main-only candidate job packages the exact tested archive and evidence after the gate succeeds. See [Workspace development image promotion](docs/workspace-runtime-promotion.md) for verified GHCR transfer and the evidence handoff to Platform. BuildKit provenance is unsigned. For rollback, select the previous reviewed UI and compatible owner set or use the source path.

**Every green `main` commit is published.** After **UI CI** succeeds for a push to `main`, [Publish workspace UI image](.github/workflows/publish-workspace-ui.yml) builds that exact commit, verifies the SBOM and provenance, scans it and pushes the public image `ghcr.io/erp4us-org/workspace-ui:<commit SHA>` with an attestation. The job summary and the `workspace-ui-image-<SHA>` artifact (`images.lock`, `images.json`) record the digest, the passing CI run and the compatibility Backend pin. Pull requests and failed runs never publish. Platform pins the digest in its `images.lock` and runs its own stack test before merging; the UI does not change Platform. The reviewed release promotion below is unchanged.

For **Pinned backend compatibility**, choose **Re-run all jobs** when retrying a failed attempt. Each attempt has its own immutable backend images, UI archive and scan artifact. The gate checks that all seven builders, the UI builder, runtime verification and all four browser jobs succeeded in that attempt; inherited successes do not qualify. The main-only candidate downloads the archive and scan by their producing artifact IDs. Record the final candidate's exact artifact ID and run attempt for [offline review](https://github.com/erp4us-org/erp4us/blob/f4ecac7caa21ebe7857557cb50ffda31a547660c/docs/development/runtime-promotion.md).

## Article retrieval recovery

On the Article detail page, retry an unavailable read without entering the ID again. Denial and a missing record remain distinct. If the access context changes, the previous result is cleared. Older Article URLs without scope use the current context and require an explicit retry after a context change. This ports the contribution in [erp4us#138](https://github.com/erp4us-org/erp4us/pull/138); the original PR remains preserved until this standalone port is verified.

Article result links and **Check reservation** links include the record ID and the verified company and organization IDs. Reopen the link or refresh and sign in from **Workspace access** to return to the same record. If the link's scope is available to you but a different one is selected, choose the named scope in the header. Each view reads again from its owner; opening the link does not register an Article or plan materials. Search phrases and search results are not restored from the URL.

### Article catalog and management

Select the verified company and organization. Search for `motor` in the Workspace header, open **Show all results** when the preview is enabled, and select **Articles**. The result list and **Products** directory use the same structured lifecycle and preferred-part filters. The same filters work with an exact published class revision and its existing typed equality and numeric range filters. Keep multi-select membership in the existing class-only path. Use the global search for SKU or name lookup; the Article directory has no text search. Pages use the owner's cursor and sort. If the owner cannot serve the combination, Workspace reports it and keeps the selected criteria.

Open the exact Article and expand **Article management and image**. With the appropriate scoped grants, review and confirm a lifecycle or policy change, upload and describe images, set the primary image, reorder or remove images, and approve, revise or withdraw a directed replacement. Find a replacement by exact SKU. Master Data owns eligibility, validity and recommendations. On conflict or an unconfirmed response, inspect the latest owner read before reviewing another change. Cancel discards the review; opening a link or selecting a filter never writes.

The [owner OpenAPI](https://github.com/erp4us-org/erp4us/blob/08811e72c56f73c3037f2bd8bd8cb2f7cf596532/contracts/openapi/master-data-v1.yaml#L1015-L1460) defines independent lifecycle, policy, image and substitution grants and revisions. The gallery requires private S3-compatible storage configured at Master Data. The owner exposes upload and removal as separate operations; replacing bytes in place is unavailable. Replacement history has no cursor: Workspace shows the incoming truncation flag and indicates when outgoing history reaches the owner's 100-row response limit. PIM edits leave established documents and BOMs unchanged.

The `pinned-article` source CI lane uses the development Backend pin in [UI CI](.github/workflows/ci.yml), disposable Garage and synthetic signed identities for PIM and Article documents. It collects browser screenshots in `article-catalog-browser-*`. The separate static compatibility lanes still use the frozen Backend pin. For a PIM-capable static installation, coordinate the matching Master Data artifact, private store and scoped identity grants with Platform; joined HTTPS/OIDC with these PIM grants needs its own evidence. To roll back the UI, retain the compatible owner and store for persisted records and media.

### Business documents

`erp-business-documents` is one component for every business record that the
Documents owner can reference. The host passes only the record's kind, its ID
and the verified company and organization; the component reads, publishes,
versions and links through the owner. A kind is enabled in
[`src/document-types.ts`](src/document-types.ts) only when both the Documents
contract and the record's owner authorize it. Documents 1.2.0 (Backend
[#622](https://github.com/erp4us-org/erp4us/pull/622)) names these kinds, and
the Workspace shows the section on the page that reads the same record:

| Kind                                               | Workspace page                               | Read / attach grant of the owner                                       |
| -------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `article`                                          | Products → Article → **Documents** tab       | `master-data.article.read` / `master-data.article.rename`              |
| `partner` (customer or supplier)                   | Partner detail                               | `master-data.partner.read` / `master-data.partner.details.write`       |
| `sales-order` (single-line orders)                 | Sales order detail                           | `sales.order.read` / `sales.order.draft.create`                        |
| `supplier-quotation`                               | Saved supplier quote draft                   | `procurement.supplier-quote-draft.read` / `…write`                     |
| `purchase-order` (v1 issued orders)                | Purchase orders → order                      | `procurement.purchase-order.read` / `procurement.purchase-order.issue` |
| `stock-run-completion` (completed standalone runs) | Stockable production run with its completion | `manufacturing.stock-run.read` / `manufacturing.stock-run.complete`    |
| `sales-quotation`, `configured-supplier-quotation` | none yet; shown as linked records only       | `sales.quotation.read` / `sales.quotation.draft.write`; supplier quote |

Partial Sales orders, exact-v2 purchase orders and measured runs have no
Documents mapping, so their pages show no section. Manufacturing orders,
delivery notes, invoices and service orders have no Documents reference kind
and stay `no-owner`. Kinds are registered once; host pages add the same tag.

**Record tab.** A compact table shows title (with file-type icon and file
name), type, category, size, current version, change date and download. No
technical IDs are shown. Drop one or several files on the zone or choose them;
each file gets a title (default: its file name) and the batch shares an
optional category and description. Files publish one after another with
progress. Each file reports its own failure. **Retry**, **Check upload
status**, **Continue upload** and **Publish stored file** reuse the
original command after an unconfirmed step instead of writing again.
Documents verifies size, checksum and format; the UI accepts PDF, PNG, JPEG,
text, CSV, JSON and e-mail (`.eml`, `.msg` up to 4 MiB). Other types stay in
the selection with a reason and are never sent.

**Detail.** Select a document to open its bookmark (`#document-<id>`) with
details, the immutable version history, linked records and on-demand activity.
Download the current or any version; the UI verifies size and SHA-256 before
saving. **Show preview** renders only inert content: PNG/JPEG as an image and
UTF-8 text, CSV or JSON as plain text, up to 2 MiB. PDFs and other files are
downloaded, never executed or embedded. **Add new version** pins the displayed
version, so a competing release closes the upload instead of overwriting.
Published versions are never changed. **Edit details** sends the owner's
revision; after a conflict the UI reloads the document. **Link to another
Article** adds a reference to the same file without a new upload; **Remove link**
is offered only while another record remains linked. Activity shows the owner's
audit actions and outcomes with "you" or "another user", because Workspace has
no identity directory for other actors.

**Central overview.** **Documents** in the sidebar (or the goal
`Find documents [text]` / `Dokumente finden [Text]`) lists every document of the
verified scope that the user may read. The shared header search matches word
prefixes in titles and current file names. Filters offer category, file type and
order; the URL keeps them as a bookmark (`/documents?tenant=…&organization=…&q=…&category=…&type=…&sort=…`)
and the access page returns to it after sign-in. The owner offers no filter by
record type alone and no date filter, so the UI does not show them; full text,
OCR and semantic search are future owner capabilities.

**E-mail.** `.eml` (`message/rfc822`) and `.msg` (`application/vnd.ms-outlook`,
at most 4 MiB) are stored as evidence. The UI offers them only as downloads and
never renders their body or HTML; it shows sender, recipients or subject only
after an owner returns them. The owner's plain-text mail evidence for purchase
orders (#623) is not used by the Workspace yet.

The [Documents 1.2.0 OpenAPI](https://github.com/erp4us-org/erp4us/blob/284061c/contracts/openapi/documents-v1.yaml)
requires the record's read grant from the table above and
`documents.document.read` for the record section, `documents.version.read`
for download and preview, and `documents.upload` plus the owner's attach
decision (read and attach grant) for publication. The CI backend pin still
names Documents 1.0.0 (Article and no mail); the other kinds and mail need a
backend at or after `284061c`. The central
overview additionally requires `documents.directory.read`; details need
`documents.metadata.write`, links `documents.link.write` plus the attach
decision of every linked record, and activity `documents.audit.read`.
Documents checks all current references with their owners; the UI hides
actions without the grant but never treats hiding as authorization.

For source rehearsal, set `ERP4US_DOCUMENTS_PORT` to the disposable loopback
Documents port for `npm start`. The existing `pinned-article` CI job runs
`tests/article-documents-live.spec.ts` with the real services and synthetic
signed identities. The frozen static compatibility path is separate.
For a joined installation, **Platform ingress** must route these same-origin
paths to Documents ahead of the generic `/v1` Master Data upstream:

| Method | Path                                                                                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/v1/documents`, `/v1/documents/categories`, `/v1/documents/{id}`, `/v1/documents/{id}/versions`, `/v1/documents/{id}/versions/{version}`, `/v1/documents/{id}/audit`, `/v1/documents/uploads/{id}` |
| POST   | `/v1/documents/uploads`, `/v1/documents/uploads/{id}/finalize`, `/v1/documents/{id}/links`, `/v1/documents/{id}/versions/{version}/download-grants`, `/v1/documents/downloads/{id}`                 |
| PUT    | `/v1/documents/uploads/{id}/content`                                                                                                                                                                |
| PATCH  | `/v1/documents/{id}`                                                                                                                                                                                |
| DELETE | `/v1/documents/{id}/links/{kind}/{entity}`                                                                                                                                                          |

Preserve the query, bearer and scope headers, and binary request/response
bodies with the owner's limits and checksum header. Keep the
[owner attachment route and private store](https://github.com/erp4us-org/erp4us/blob/26952a23262d92d67656ea38068caabd3ad3fc39/docs/development/documents.md)
behind their service boundary. The deployed ingress and successful HTTPS/OIDC
author, reader and foreign-scope journeys need joined Platform evidence.
Retain the Documents metadata and private objects together when rolling back.

### BOM Explorer

Open **Manufacturing → BOM Explorer**, or enter `Find BOMs MACHINE-A` in
Workspace (`Stücklisten finden MACHINE-A` in German). Search by SKU, Article
name or revision in the shared goal. Compare released or authorized draft
revisions by status and validity date. The directory uses Manufacturing's
cursor, and the scoped revision bookmark rereads the same pin. From Products,
open the matching BOM directory or **Where used** for the selected Article.
Exact Article links from a BOM resolve the SKU again with Master Data.

On a released revision, **Gross structure** displays the owner's exact
quantities for the requested whole-EA output. Expand assemblies and inspect a
path to see its per-parent and extended quantities. The unpinned effectivity
lookup asks for a revision choice when several released revisions apply.
**Where used** shows direct parents, maximal transitive paths or grouped
top-level usage and reports the owner's pagination and incomplete search
separately. These are design and gross planning reads. For standalone measured
actuals, start from an eligible released revision as described below. The
Sales-linked production workflow retains its existing routes and references.

With the scoped draft and Article grants, create a draft from an Article or
copy the lines of an exact released revision into a new draft. Edit validity,
note and component lines against the displayed owner version. Validate the
draft, then review and explicitly release with the additional release grant.
After a version conflict or uncertain result, read the current revision before
making another change. The classic Manufacturing planner and opt-in immutable
revision form remain available on their existing paths.

The [Manufacturing v1.1 contract](https://github.com/erp4us-org/erp4us/blob/8890831f0a4a3b1782ae67bc2c815f46d878780c/contracts/openapi/manufacturing-v1.yaml)
is exercised in the existing `pinned-bom-revisions` job with disposable
Manufacturing, Master Data and MongoDB. Its `bom-explorer-browser-*` artifact
records the running UI revision, backend SHA, locale, viewport and route
alongside the screenshots. The frozen compatibility lanes retain their own
owner pin; BOM Explorer on an older owner reports the directory unavailable.

### Standalone stockable production runs

Open **Manufacturing → Stockable production runs** and choose a released,
authored revision in **BOM Explorer**. You can also find it by SKU or name in
the shared Workspace goal. **Record production actuals** opens the exact BOM
revision. Choose an active warehouse bin, enter the planned batch, measured
consumption, measured good output and the unexplained shortfall (including
zero), then review and record the completion. All counts are whole EA. Every
input must match the pinned batch requirements; Manufacturing verifies and
freezes the Articles' explicit EA stock-unit configuration with increment 1.
The shortfall has no stock movement or disposition.

Share the scoped run link with the stock poster. **Recorded by Manufacturing**
means the measurements are saved. **Posted by Inventory** means Inventory
debited free stock and credited the good output in the chosen bin. Review and
confirm posting separately. The detail shows the immutable posting, fresh
bin balances and matching movement IDs from up to 250 recent warehouse journal
entries. Older entries can be inspected via the full journal link. The
pinned owners expose exact run reads by UUID; keep the run link to reopen it.

After an uncertain write, check the exact run evidence before proceeding.
A missing or denied read does not resolve an uncertain write. An explicit
retry from the same open review reuses the run ID, request, actor and scope.
Reviews are in memory; reopening a link only reads. After an Inventory
conflict, refresh before reviewing another post.

Recording uses `manufacturing.stock-run.read`, `manufacturing.stock-run.complete`,
`manufacturing.plan.read`, `master-data.article-unit-roles.read` and warehouse
layout read. Posting uses `inventory.stock-run.read`, `inventory.stock-run.post`
and Manufacturing run read. Bin balances and journal readback use the existing
Inventory warehouse-stock read and journal grants. Configure the trusted
Manufacturing peer and preserve both owner histories with the stock ledger
as described in the [pinned Backend #605 owner guide](https://github.com/erp4us-org/erp4us/blob/96a72d3513296801d413fc08d0e83414b1d00db9/docs/development/standalone-stock-runs.md).
The `pinned-stock-runs` CI lane uses disposable owner services with synthetic
signed identities. The frozen compatibility lanes retain their existing pin;
joined HTTPS/OIDC qualification of the new grants and owner pair is separate.

### Sales order links

On **Sales orders**, use **Open saved order** after saving, **Open confirmed order** after confirmation, or the order reference in the list. The bookmark carries the verified tenant and organization and reads the saved snapshot from Sales with `sales.order.read`. **View help** explains the saved fields and status. Confirmation and reservation remain separate actions.

Sales orders hold 1–50 lines since [Backend #657](https://github.com/erp4us-org/erp4us/pull/657).

- **Order page:** shows every line with its discount and net, the subtotal, the document discount, the total, the requested delivery date and, for cancelled orders, the reason. **Open order confirmation** reads the owner PDF of a confirmed or cancelled order.
- **Per-line work:** reservation and shipment open per line from the lines table. Allocation and execution stay limited to single-line orders.
- **Change and cancel:** with `sales.order.change`, **Change order** sends the delivery date, the quantities and removed lines. With `sales.order.cancel`, **Cancel order** sends a reason. Both use the loaded revision and a command ID that only a retry of the same command reuses; the page then reads the order again.
- **Mock sandbox:** the `normal` scenario adds the synthetic orders `SO-00000002` (several lines) and `SO-00000003` (cancelled).
- **What is missing:** with `procurement.purchase-order.read` and `inventory.reservation.read`, a confirmed order shows Procurement's availability per part ([Backend #660](https://github.com/erp4us-org/erp4us/pull/660)).
  - **Order the missing parts** reads the proposal per preferred supplier and lists unresolved parts with their reason.
  - **Create draft purchase orders** saves it by command ID.
  - The order's purchase orders can be issued or cancelled on their revision.
  - **Purchase orders** lists the purchase orders raised for Sales orders, with **Overdue only**.
  - The mock scenario `order-purchasing` adds the draft and issue grants and walks `SO-00000002` through the flow; other scenarios show it read-only.

The [combined Sales directory contract from Backend #597](https://github.com/erp4us-org/erp4us/blob/23f001dcd93d58f73486540f0842e2a88fd8648f/contracts/sales-order-directory-v1.md) supports one exact reference at a time: order number, captured customer code, customer ID, line SKU or technical order ID. Browse both order kinds and continue with the owner's cursor. With `master-data.partner.read`, use **Find customer** and choose a current catalog match by code and name. The resulting order search uses that customer's exact ID; the orders still show their saved customer and product snapshots. The same discovery works when choosing a customer for a draft. Enter the exact number `SO-00000001` or the explicit goal `Find sales orders SO-00000001` (`Kundenaufträge finden` in German) in Workspace to open that same search. If Sales reports an ambiguous number, no record is selected; refine by another known reference or browse and open the intended order. Browser Back from a result rereads the same criteria and page in the unchanged session and scope.

Sales assigns the `SO-` number at confirmation. Both kinds share the same series within the issuing company and organization. A combined result link pins the order kind alongside the technical ID and scope, so a shared UUID cannot open the other kind. Drafts are awaiting a number; previously confirmed orders that the directory explicitly reports as unnumbered keep that status. When the combined route is unsupported, the existing single-line directory remains available and the UI reports its limited coverage. On owners without either directory, classic browsing and exact UUID bookmarks still work; exact directory search and order-number readback are unavailable. The development `pinned-article` CI job runs both Sales directories with real Sales, Master Data and MongoDB. Its `article-catalog-browser-*` artifact collects browser screenshots and metadata. The frozen compatibility lanes retain their separate pin.

#### Order flow and order file

**Sales → Order flow** (`/sales/order-board`) reads `GET /v1/sales/board/sales-order` and shows each open order in the stage Sales reports; the columns, their order and counts come from Sales (record-stage-v1), empty ones collapse. **At risk** and **blocked** narrow the board, **List** shows the same orders as a table, and a card's hover card reads its latest three timeline entries when it opens. A card opens the order file (`/sales/orders/:id/file`): `GET /v1/sales/orders/{id}/file` (the merged timeline, record-timeline-v1), `GET /v1/sales/stage/sales-order/{id}` (process bar, reasons) and the saved order (facts, lines). The order page links to its file and back. Owner keys are translated in `src/record-texts.ts`; an unknown key or source shows the owner's text.

The building blocks are generic: `erp-board` (`src/record-board.ts`), `erp-timeline` (`src/record-timeline.ts`) and `erp-record-file` (`src/record-file.ts`) with the contract decoders in `src/record-file-api.ts`. Another area (production, purchase orders, quotations, complaints, service orders, article files) adds an adapter like `src/sales-order-flow.ts` and its keys, not new components. In the mock sandbox, **Order flow** shows twelve synthetic orders of a company with its own production; `SO-00000142` is blocked and `SO-00000144` and `SO-00000147` are at risk.

#### Partial delivery and backorders

Find the confirmed partial-delivery order by its `SO-` number, or open its
scoped bookmark. Partial orders are included when the
[isolated owner reference](https://github.com/erp4us-org/erp4us/blob/23f001dcd93d58f73486540f0842e2a88fd8648f/contracts/partial-fulfillment-reference.md)
is enabled at Sales. With the earlier single-line directory and partial-detail
API, find a partial order by its exact **Order ID** or use its existing
bookmark. The classic creation and confirmation flow still uses its single-line
contract.

The order detail shows requested pieces from Sales and current allocated,
dispatched, remaining and backordered pieces from Inventory. Choose a line and
shipping warehouse to review an initial allocation. Review a dispatch only
after Inventory records held pieces. For a backorder, **Receive from another
warehouse** uses the existing internal stock transfer. Confirm its receipt,
return to the same line, explicitly allocate available stock, then review and
post a separate dispatch. The receipt changes warehouse stock; it does not
allocate or dispatch anything. Other lines retain their own holds.

Reading the position and fulfillment journal requires
`inventory.reservation.read` in addition to the scoped `sales.order.read`.
Allocation and dispatch have separate Inventory reserve and settle grants.
The receipt also requires warehouse layout, stock, transfer and journal grants.
After a conflict, refresh evidence before preparing another command. If the
outcome is uncertain, check the exact journal first or retry the reviewed
request with its original ID, actor and scope. Bookmark posting links while
they are visible: Inventory provides exact fulfillment entries by command ID,
without an order-wide journal list. Journal bookmarks reread historical
evidence; they do not replay writes.

The existing `pinned-article` CI job exercises this flow at Backend
`23f001dcd93d58f73486540f0842e2a88fd8648f`, with isolated Sales and Inventory,
MongoDB and synthetic signed actors. Keep the legacy automatic reservation
worker off the reference scope so it cannot claim the same line. The frozen
static compatibility and real HTTPS/OIDC lanes retain their existing profiles;
this pilot still needs joined HTTPS/OIDC evidence before Alpha exposure.

See the [cutover evidence](docs/ui-cutover.md) for the upstream reconciliation, pinned run history and rollback procedure.

### Managed Kanban replenishment

Open **Warehouses → Kanban replenishment** or enter **Open Kanban
replenishment** in the shared Workspace goal (**Kanban-Nachschub öffnen** in
German). With `inventory.kanban.read`, browse outstanding and completed
requests in the selected company and organization. Apply the status and optional
point filters before selecting a row. A request links to its current point and
shows the terms frozen at the original signal. Inventory has no point directory;
keep a scoped point bookmark when setting up a point with no requests.

With layout read and `inventory.kanban.setup`, choose two distinct active bins,
the exact SKU and material revision, and the whole-EA container size. Review
before saving. Later edits and pauses use the saved point revision; they do not
replace the item, bins or quantity on existing requests. `inventory.kanban.signal`
records a single empty-container occurrence without affecting stock. Keep the
original scoped request link if a reply is lost. Checking it only reads;
explicit retry from the open review uses the same request ID, body, actor and
scope. A missing or denied read does not resolve an uncertain write.

Fulfillment needs `inventory.kanban.fulfill` and layout and stock read access.
Select both current bin snapshots for the frozen request, then review and post
one full refill. Inventory checks current layout and stock revisions, preserves
other holds, and commits the transfer with completion. The current stock shown
afterward is a fresh read. Journal access additionally requires
`inventory.warehouse-stock.journal.read`. The UI reads the exact cross-warehouse
posting; inside one warehouse it checks up to 250 recent journal entries and
links to the full warehouse journal. A refill does not record consumption or
make any claim about withdrawals.

The [owner guide and rollout notes](https://github.com/erp4us-org/erp4us/blob/944cc33be3d5e45296bea782d0167e95354b8818/services/inventory/warehouses-v1.md#managed-kanban-from-warehouse-stock)
describe provisioning (`provision-warehouse`), older owners and rollback.
The existing development `pinned-article` lane exercises the UI against the
real Inventory owner and MongoDB with synthetic signed identities. The frozen
compatibility pins are separate; Kanban through real HTTPS/OIDC requires a
compatible Inventory runtime and the corresponding scoped roles.

### Issued purchase orders

With `procurement.purchase-order.read` in the selected company and organization, open **Purchase orders** from the module rail. Find issued orders by exact PO number or order ID, supplier code or ID, and SKU. The filters combine on the same order. Pages follow the Procurement cursor. Open a row by its PO number; a historical order without a number uses its order ID. Both bookmarks reread the linked record in its verified scope.

The [Procurement directory contract from Backend #543](https://github.com/erp4us-org/erp4us/blob/caeac7e205d9995e9ab44654e4de652f9b8eba4c/contracts/procurement-purchase-directory-v1.md) provides the issued supplier snapshot, lines and quantities. A receipt observation has a scope, sequence and projection time; unknown evidence leaves those facts unset. With the respective Master Data read grants, open the current supplier profile or resolve an Article by its exact SKU. The existing issued batch remains reachable from **Order provenance**. The directory is read-only and reports unavailable separately from an empty result, including on an older Procurement owner without the route.

`npm run test:e2e -- tests/purchase-directory.spec.ts` uses browser fixtures. The existing `pinned-article` lane uses the development pin above for `tests/purchase-directory-live.spec.ts`, with disposable Procurement, Master Data and MongoDB. Its `article-catalog-browser-*` artifact collects the live directory and detail screenshots with source SHA and viewport. The frozen compatibility lanes retain their existing pin; the new directory is not qualified through real HTTPS/OIDC by this development run.

### Published Article classifications

Open **Browse Article classes** from Products or Workspace, or enter that goal in the existing Workspace input (**Artikelklassen durchsuchen** in German). With `master-data.classification.read` in the selected company and organization, search current published classes or open **Reusable attribute definitions** to search immutable definitions. Try **Elektromotor** or **Gewinde** in German, and **Drive motor** or **Thread size** in English, where those terms have been published. The [localized owner contract from Backend #489](https://github.com/erp4us-org/erp4us/blob/e4df180847574f05348bf5f802f89974fc12e2d0/docs/development/article-classification.md#find-definitions-and-classes-by-localized-terms) matches labels, synonyms and canonical names exactly, including case and spaces, and returns at most two candidates. Two candidates indicate ambiguity; choose explicitly. Links retain the verified company and organization, UUID and exact revision. Master Data supplies localized labels for the exact class and its required or optional attributes; without a translation for the current language, it returns the canonical name.

**Browse canonical names** opens the separate [Backend #466 catalog](https://github.com/erp4us-org/erp4us/blob/c44aeec01f86e0657695c3eef0bc6f535b07c8fc/docs/development/article-classification.md). Both lists read 25 records at a time with an optional exact canonical-name filter. If the localized route is missing, a bookmarked revision offers a separate canonical read. Unavailable localized searches are reported as unavailable.

From the classification workspace, choose **Create a reusable attribute** with verified `master-data.classification.define` and `master-data.classification.read` in the selected scope. Define text, integer, exact decimal with a registered unit code, enumeration, or boolean. Optionally add a German or English label with up to four synonyms per locale. **Review definition** shows the scope, fresh UUID and exact JSON. **Apply definition** separately sends the reviewed body to the [immutable scoped Master Data PUT](https://github.com/erp4us-org/erp4us/blob/7269a058bfb1c5b594832034c6e101782b6b02d4/contracts/openapi/master-data-v1.yaml). To change a definition, create a new UUID.

With the [bounded definition owner from Backend #492](https://github.com/erp4us-org/erp4us/blob/7269a058bfb1c5b594832034c6e101782b6b02d4/docs/development/article-classification.md), enter both inclusive endpoints or leave both blank for no range. For example, motor pole pairs can use integer `1`–`12`; timber moisture can use exact decimal `0`–`100` if `PCT` is registered in the scope. Decimal bounds accept a point or comma without grouping and are sent as canonical strings in the same unit, without rounding or conversion. Zero is a bound; a blank pair is not. Workspace opts in to `numeric-range` for bounded writes and definition discovery and reads. Master Data rejects inverted bounds and unregistered units at Apply and rejects out-of-range nominal values when applying an assignment. A blank optional nominal value remains unknown. The catalog still matches exact values only.

After Apply, Workspace compares both exact localized reads against the proposal, including its bounds. This also handles a conflict or lost acknowledgement; a missing or denied read does not resolve an unknown outcome. **Check exact definition again** only reads. Bookmark **Open exact attribute definition** to reopen the immutable result; switch the Workspace language to see its other label and synonyms. Reviews stay in memory and are cleared on scope or session change. Readers can use the bookmark without the define grant. Withdraw define permission to stop writes while retaining reads. Run `npm run test:e2e -- tests/article-attribute.spec.ts` for fixtures. The existing pinned Article job runs `tests/article-attribute-live.spec.ts` with a disposable scoped identity. Joined HTTPS/OIDC acceptance for bounded authoring is separate.

Choose **Compose an Article class** from **Browse Article classes**, or enter the same goal in Workspace (**Artikelklasse zusammenstellen**). A steward needs both classification read and define grants in the verified company and organization. Search for reusable definitions by exact localized term, choose the saved definition by label and ID, and mark each slot required or optional. For a motor class, for example, use a bounded integer for pole pairs and an exact decimal with its registered unit for rated power. Enter a canonical class name and optional German and English labels and synonyms.

**Review class revision** shows the scope, proposed UUID and revision, selected slots and exact JSON. **Publish class revision** sends that proposal once to the [existing immutable Master Data PUT](https://github.com/erp4us-org/erp4us/blob/7269a058bfb1c5b594832034c6e101782b6b02d4/contracts/openapi/master-data-v1.yaml#L113-L160). After a conflict or an unconfirmed response, Workspace compares both exact localized reads; **Check exact class revision again** only reads. Bookmark **Open exact class revision** to return with read permission. From a published revision, **Compose the next class revision** starts with its slots and canonical name, advances the same UUID by one revision, and asks for that revision's translations. If the proposed revision already exists, open it and inspect it before composing from it. Existing Article assignments retain their original class and constraint revisions.

The authoring links for a reusable attribute, a new class and a successor retain the verified tenant and organization through Workspace sign-in, reload and browser history. A successor link also pins its published source revision, which is read again. If another scope is selected, select the linked company and organization in the header; the linked scope must grant classification read and define access. Navigation never submits a write or restores a draft or review. Returning to an editor through a full-page browser history restore requires sign-in again, as on reload. Extra query fields and malformed selectors are rejected.

`npm run test:e2e -- tests/article-class-composer.spec.ts tests/classification-authoring-links.spec.ts` exercises browser fixtures. The existing pinned Article lane runs `tests/article-class-composer-live.spec.ts` against Master Data with disposable signed identities, including role and scope denials and a historical assignment after slot replacement. The existing HTTPS lane also tests the attribute editor callback with a foreign-scope denial. A successful steward callback, successor read and explicit publication through real HTTPS/OIDC still require the compatible owner and scoped steward and reader grants in the [Platform source rehearsal](https://github.com/erp4us-org/erp4us-platform/issues/187). See [Backend #435](https://github.com/erp4us-org/erp4us/issues/435).

Enter **Find Articles by classification** (**Artikel nach Klassifikation finden**) in Workspace, or open a published class revision from Products. With both `master-data.classification.read` and `master-data.article.read`, find Articles whose current assignment uses that exact revision. Browse all assignments, or filter by up to four distinct attributes on the same assignment. Values can be text, enumeration, signed integer, exact decimal in the displayed definition unit, or Yes/No. **Find Articles** explicitly applies the filters and shows their scope. Case and spaces are preserved for text and enumeration. Decimal input accepts an ungrouped point or comma and is sent as a canonical string without rounding or unit conversion. Unknown optional values match no exact filter, including zero and No. Each page is a new Master Data read with the same applied filters. Editing a filter discards the page and its cursors. Article results link to the existing detail in the verified company and organization. The bookmarked class revision reopens the form; filters and cursors stay in memory.

The [owner guide at Backend #487](https://github.com/erp4us-org/erp4us/blob/1b8d92d977f31997f973711c8fbf87d939632349/docs/development/article-classification.md#find-catalog-articles-by-exact-classification) includes the [exact numeric contract from #483](https://github.com/erp4us-org/erp4us/blob/f7fae39d8178dd1fa33a4115258dfdb1aa3a0247/contracts/openapi/master-data-v1.yaml). A single text/enum filter still uses the legacy query parameters; a single numeric/boolean filter or any combination uses the typed `criteria` array. The classification client opts in to boolean representations on definition and assignment reads, on filters that use a boolean, and when saving an assignment for a class with a boolean slot. The header grants no additional access. Unsupported criteria or a 406 response are shown explicitly; Workspace does not retry with fewer filters or report a successful empty result. The Alpha.3 Master Data pin still serves class-only and single text/enum queries.

On a published class revision, combine optional SKU/name text with exact typed filters or inclusive numeric ranges in the definition's unit. With text, sort by relevance, name or SKU across all pages; an eligible exact SKU always leads. Without text, the existing UUID-ordered class and facet list still works, including single-choice membership for multi-select attributes. That membership filter cannot be combined with text on this contract. The UI does not drop criteria when an older owner cannot serve the request.

Run `npm run test:e2e -- tests/article-classification.spec.ts` for browser fixtures. The `pinned-article` CI lane uses the development pin described above, which includes [Backend #525](https://github.com/erp4us-org/erp4us/commit/8b5351a7900d542a41fc4c6503615ba8a8aa1f6e) and [Backend #523](https://github.com/erp4us-org/erp4us/commit/a1530dae840a4179a56f95d75068d1a50d22074a). Its `ERP4US_CLASSIFIED_CATALOG_E2E=1 npm run test:e2e -- --grep 'real API:'` exercises Article and partner catalogs, bounded definitions, nominal assignments, localized resolution and multi-select membership with synthetic signed identities. Once a scope has bounded definitions, retain a range-aware Master Data owner even when rolling back the UI. The frozen Alpha.3 compatibility pin is separate.

On an existing Article’s details, **Nominal classification** shows its saved values with `master-data.article.read` and `master-data.classification.read` in the selected scope. Open **Assign Article classification** (**Artikelklassifikation zuordnen**) in Workspace to find the Article and reach the same details. With `master-data.classification.assign`, choose a published class revision and enter the full nominal specification. For a boolean slot, Yes and No are both recorded values; leave an optional selection at Unknown to omit the value.

**Review assignment** shows the values and revision before **Apply assignment** appends the full set using the [existing Master Data PUT](https://github.com/erp4us-org/erp4us/blob/055232bd5b61233cbdbd6fb28663cc501fa0fc9f/contracts/openapi/master-data-v1.yaml#L248-L284). Corrections keep the class and use the same or a newer published class revision. The scoped exact assignment link reopens the saved values and their original schema. After a conflict or an unconfirmed save, Workspace reads and compares the attempted revision; checking again only reads. Withdrawing the assign grant leaves the reader available.

`npm run test:e2e -- tests/article-assignment.spec.ts` checks the browser fixtures. The existing `pinned-article` lane also runs `tests/article-assignment-live.spec.ts` against the real owner with an explicitly scoped synthetic browser steward. The test creates its own class and comparison Articles for exact write, readback and combined-filter checks. Shared class seeds, the Alpha.3 compatibility pin and deployed identity profiles are unchanged. Joined HTTPS/OIDC evidence for numeric and boolean types follows Platform.

#### Multi-select attributes

With the [multi-select owner from Backend #505](https://github.com/erp4us-org/erp4us/blob/c6d313cff7727544f7d05cd9dc130c56de3d5d61/docs/development/article-classification.md#multi-select-definitions-and-exact-membership), define a **Multi-select** attribute with 1–16 canonical choice IDs, such as `oiled`, `sanded` and `sealed`, and a maximum of 1–8 choices per assignment, at most the number of IDs. Translated labels and synonyms describe the attribute. Choice IDs stay the same in both languages. Master Data returns IDs in ascending order. To change the vocabulary or limit, create a new definition and publish a new class revision; saved assignments still open their original revision.

In the assignment editor, check **Record a known selection** and select zero or more IDs within the displayed limit. A checked box with no IDs records **Known none**, which satisfies a required slot. Leave an optional slot unchecked for **Unknown**. In the exact class catalog, choose the attribute and one **Exact choice ID**. This filter matches current assignments that contain the ID in that slot, including assignments with additional IDs. It does not match Unknown, Known none, another slot, or a different class revision. Use the membership filter by itself. The UI sends the independent `X-Erp4us-Classification-Multi-Select: true` opt-in on definition discovery and reads, assignment reads, applicable writes, and membership queries. The header changes no grants.

The browser fixtures cover the localized editor, explicit empty and omitted values, exact filter transport, owner denial and cancellation on scope change. `tests/article-multi-select-live.spec.ts` exercises the same development pin with real Master Data reads and writes, including a match with multiple IDs, comparison Articles and historical readback. The proof creates only disposable data. Joined multi-select acceptance through real HTTPS/OIDC remains separate. Once a scope uses the type, retain a multi-select-aware Master Data owner when rolling back the UI.

### Article units — isolated opt-in

Open an existing Article under **Products** to read its stock increment and effective purchasing and sales defaults. **View help** explains the fields and gives exact quantity examples in English and German. Unconfigured Articles, including service-only Articles, can stay unconfigured. An owner-confirmed absence, access denial and unavailable evidence appear separately.

The [Master Data contract from Backend #376](https://github.com/erp4us-org/erp4us/blob/0748f19acaea2e0f930661012eb521088afca86f/docs/development/article-unit-roles.md) requires `master-data.article-unit-roles.read` in the selected scope. A steward also needs `master-data.article-unit-roles.write` to edit and explicitly save against the displayed configuration revision. To select an additional stock or sales unit, look up its registered ID under `master-data.unit.read`. The owner exposes a scoped exact ID read; there is no unit list or code search.

Purchasing inherits stock unless the steward explicitly chooses a pack override. With `master-data.article-pack-rule.read`, the owner exposes the current rule for that Article for selection. A recorded pin can be kept even if a newer rule exists. Discovering any other historical revision would require an authorized historical lookup from Master Data. Pack revisions are evidence for the unit configuration; saving it does not revise the legacy pack rule, the Article's general fields, quotes or inventory. After a conflict or uncertain save, read the current configuration before editing again. For an uncertain save, the UI compares that read with the submitted revision and settings.

In a disposable loopback profile with compatible Master Data, set `articleUnitRoles: true` in the existing public `demo-oidc.json` for `http://127.0.0.1:4200`. The flag defaults to off and changes no grants. Removing it disables the section and leaves recorded owner revisions intact. No shipped profile, Alpha.2 pin or model route opts in. `npm run test:e2e -- tests/article-unit-roles.spec.ts` uses browser fixtures. The [exact Backend main run](https://github.com/erp4us-org/erp4us/actions/runs/48196310860/attempts/1) passed with the real owner and store and synthetic identity. A joined opt-in browser run through real HTTPS/OIDC still requires a reviewed profile with the added scoped grants.

## Workspace shell

The shared header puts the verified company and organization beside the logo, the single search at the viewport center, and the account avatar at the right. On narrow screens the search moves to a centered second row. Open the avatar for **Personal settings** (language, theme and density), **Workspace access** or **Local demo access** where available, and OIDC sign-out. Escape closes settings and returns focus to the toggle.

The existing `GET /v1/session` supplies grants and, where available, an optional [Master Data display name](https://github.com/erp4us-org/erp4us/blob/87b0811a597098fb234f346b388657f355c9956a/docs/development/identity.md#optional-session-display-name). An absent or invalid name uses **Signed in**. Unnamed grants use **Scope 1**, **Scope 2**, and so on in the current session, matching instructions on scoped links. These labels distinguish choices without inferring a business identity. The [owner naming gap](https://github.com/erp4us-org/erp4us/issues/191) still limits recognition when an installation does not supply names. Sign-out, expiry and replacement clear the actor name; changing scope preserves the account and clears previous search evidence and conversation.

One sidebar holds the modules with their icons and, below the active module, its sub-areas as text entries. Collapse it to a 56 px icon rail without losing the translated names or tooltips; there a module opens its sub-areas in a popover by click, touch or keyboard, and Escape closes it and returns focus to the module. On phones the **Menu** button opens the same tree. A slim breadcrumb bar below the header shows the full path (module, sub-area, list, record); it and, on record pages, the horizontal process bar stay in place while the page scrolls.

The permanent footer shows the UI package version. It shows no deployment environment or background activity because no owner projects them; the [Platform distribution work](https://github.com/erp4us-org/erp4us-platform/issues/68) tracks versioned runtime composition. The application health link uses the [existing platform diagnostics contract](https://github.com/erp4us-org/erp4us/blob/8a4e0c15dfb205e547fd6530769a40a1453aed0b/contracts/openapi/diagnostics-v1.yaml) and shares its read with Administration. Only a verified `platform.health.read` grant enables that read; without it the footer shows no health entry. The summary describes application probes; it surfaces failed probes and an observed stale Article Relay heartbeat. The footer treats observations older than two six-second polling periods as stale and reports denied or unavailable reads separately.

On phones, scroll past the page content to reach **Status details** and **Notifications**. **Status details** expands without covering the page; Escape closes it and returns focus. User-facing background activity still needs an owner projection ([Workspace RFC #191](https://github.com/erp4us-org/erp4us/issues/191)).

### Scoped notification inbox — isolated opt-in

Open **Notifications** to see retained Inventory shortage alerts in the selected company and organization. The footer reads Registry's personal unread count on scope changes, when opening or refreshing the inbox, and after a state action. A truncated count covers only the latest 1,000 retained alerts. The inbox follows Registry's cursor. Use **Mark as read** or **Acknowledge** to advance your own state; neither action resolves the shortage. **Open frozen shortage evidence** reads the exact saved Inventory plan in the verified scope, without changing your notification state. Close the drawer with Escape or **Close**. Unverified access, disabled configuration, denied access, unavailable owner data and an empty result are shown separately.

The [Registry OpenAPI from Backend #560](https://github.com/erp4us-org/erp4us/blob/151c6af6b83309039ddabef34b4cb0245cc50cf9/contracts/openapi/registry-workspace-notifications-v1.yaml) requires both `inventory.material-plan.read` and `manufacturing.plan.read` in the receiver's configured company. For a disposable source rehearsal, set `workspaceNotifications: true` in the existing public `demo-oidc.json` and `ERP4US_WORKSPACE_REGISTRY_PORT` to the loopback Registry HTTP port before `npm start`.

A joined installation needs the [reviewed Registry, Inventory and broker opt-ins](https://github.com/erp4us-org/erp4us/blob/151c6af6b83309039ddabef34b4cb0245cc50cf9/docs/development/workspace-shortage-inbox.md), verified actor bindings through OIDC, and exact same-origin ingress routes ahead of the generic UI/API upstream:

| Method and path                                                                      | Owner                      |
| ------------------------------------------------------------------------------------ | -------------------------- |
| `GET /v1/workspace/notifications` (preserve `limit` and `cursor`)                    | Registry                   |
| `GET /v1/workspace/notifications/count`                                              | Registry                   |
| `PUT /v1/workspace/notifications/{notificationId}/state`                             | Registry                   |
| `GET /v1/inventory/reservations/{orderId}/{lineId}/material-plan/{planId}/shortages` | Inventory (existing route) |

Preserve bearer and scope headers and non-cacheable responses. The stock static UI runtime returns 404 for Registry notification paths until installation ingress opts in. Set `"workspaceNotifications": true` in the [administrator-owned HTTPS public configuration](docs/workspace-https-runtime.md) only after Platform has validated the joined grants and routes. The flag grants no access; removing it disables the inbox without changing owner data. Browser fixtures (`npm run test:e2e -- tests/workspace-notifications.spec.ts`) cover UI behavior. [Backend CI at the contract pin](https://github.com/erp4us-org/erp4us/actions/runs/49040605241/job/150845834287) exercises live Registry, Inventory, MongoDB and JetStream with synthetic signed actors; the existing UI compatibility profile does not qualify this opt-in through real HTTPS/OIDC.

## Read-only service administration

**Administration** is one workspace with ten areas in `PageTabs`: Overview, Users & roles, Companies & organizations, Services & containers, AI & Models, MongoDB, NATS & JetStream, Interfaces, Diagnostics & logs, and Updates & maintenance. Each area has a direct link such as `/administration#messaging`. Areas show only owner-backed evidence and the verified session. Where no owner interface exists, the area says so and links the owner requirement. See the [administration workspace concept](docs/administration-workspace.md) and the separate [missing backend interfaces](docs/administration-backend-gaps.md).

In **Services & containers**, compare probe readiness with the optional observer's timestamped container states for Master Data, Manufacturing and Article Relay. The probe evidence shares the footer's health read. The [runtime and log contracts](https://github.com/erp4us-org/erp4us/blob/ca5dd67427c47979666f21918966fcad0c78661d/contracts/openapi/diagnostics-runtime-preview-v1.yaml) require independent platform grants. Choosing Manufacturing or Article Relay filters the already bounded diagnostic log window in the browser, with the same live and history controls. A company or organization switch closes the previous log window and clears observations before loading the new context.

**Manufacturing restart preview** in **Updates & maintenance** shows access denied to diagnostics users without `platform.service.restart`. A verified platform grant lets the operator open Administration and see that the preview is unavailable and execution is disabled. See the [restart preview owner handoff](docs/administration-restart-preview.md) for the development-only pin and the gaps that prevent a safe browser preview.

With `platform.health.read`, **Check model status** in **AI & Models** shows Registry's optional chat (fast route) and embedding capabilities separately. The [reviewed Registry response at `c6b990b2`](https://github.com/erp4us-org/erp4us/blob/c6b990b2f03584eb44768d5e02ba85544cda3a9c/docs/development/workspace-intent-pilot.md#draft-internal-http-interface) gives local configuration and callability, without probing a provider. Legacy responses do not establish either capability's status. Classic business search stays available without AI. A compatible deployment needs an exact same-origin `GET /v1/admin/workspace-model-health` route to the trusted Registry owner ahead of the generic diagnostics route. The published alpha and standard compatibility profile do not wire this optional Registry route; [`tests/model-capability-status.spec.ts`](tests/model-capability-status.spec.ts) supplies browser fixture evidence.

See the [demonstrator role walkthrough](docs/ui-evidence/87/README.md) for the seeded demo accounts, sign-in and scope checks, and separate Administration fixture evidence.

## Global workspace input

With a verified organization grant, use **What do you want to do?** in the shared header to search or open a supported goal from any Workspace page. Examples appear while you interact with the search. Open **Workspace conversation** to see available assistance, workflow shortcuts, and recent requests for the selected scope. The module navigation remains available.

Enter a classic catalog term such as `motor`. In profiles with the Article preview enabled, Enter shows direct Article results and **Show all results**; select that link or press Enter again in the header to open **Extended Search**. Other profiles open the full view directly for catalog terms. Extended Search uses the existing SKU/name and partner code/name reads, with separate owner-backed object types, filters, sorts, and cursors. It does not fan out an arbitrary term to transaction directories. Explicit classic goals such as `Find sales orders SO-00000001` and exact Article lookups still open their existing workflows. No model is needed.

Compact keywords and SKU-shaped references, active filters, sort and object type can be reopened in that verified scope after sign-in. Choose the linked company and organization if a different one is selected. Longer or free-form searches stay in the current view and must be entered again if reopened. For those phrases, partner search needs a selected Customer or Supplier role and uses the existing bounded POST lookup; an older owner may also require a role and code order. Owner cursors stay in memory and reopened links start at the first page.

See the [running desktop and mobile walkthrough](docs/ui-evidence/265/README.md) for the `motor` search, the filtered Article results and the company switch.

| Goal                      | Example and next step                                                                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Article lookup            | `motor` searches the Article catalog by SKU or name. `Find article NM-1000`, `Finde Artikel NM-1000`, and `Find article named "Input socket"` open exact lookup. Results link to scoped Article records.                                                                                       |
| Business partners         | `Browse customers`, `Browse suppliers`, `Kunden durchsuchen` or `Lieferanten durchsuchen` opens the same catalog as **Master data → Business partners**, with the requested role selected.                                                                                                     |
| Manual purchase draft     | `Order 20 input sockets` or `Bestelle 20 Eingangsbuchsen` prefills an exact Article name and whole-piece quantity for preview. The full machine phrases below are also supported.                                                                                                              |
| Supplier confirmation     | `Record supplier confirmation` or `Lieferantenbestätigung erfassen` opens the issued-line evidence form. If the references are already known, append the plan, purchase order and line IDs in that order to prefill the direct form. Enter the remaining evidence and preview explicitly.      |
| Supplier prices           | `Preview supplier prices` or `Lieferantenpreise prüfen` opens the scoped supplier and CSV form when the preview is enabled.                                                                                                                                                                    |
| Frozen material shortages | `Explain material shortages` or `Materialengpässe erklären` opens the exact-plan form. Append the order, line and plan IDs in that order to read the plan directly.                                                                                                                            |
| Saved supplier offers     | `Show saved supplier quotes for this planned purchase line` or `Zeige gespeicherte Lieferantenangebote für diese geplante Einkaufsposition` opens the existing reservation workflow when planned quote selection is enabled.                                                                   |
| Saved shipment            | Enter `Show saved shipment ORDER-ID LINE-ID` or `Zeige gespeicherten Versand AUFTRAGS-ID POSITIONS-ID` with the exact IDs in the selected company and organization.                                                                                                                            |
| Saved production run      | Enter `Show saved production run ORDER-ID LINE-ID NM-1200/A` or `Zeige gespeicherten Fertigungslauf AUFTRAGS-ID POSITIONS-ID NM-1200/A` with the exact IDs and assembly pin. The execution proof also supports `NM-1100/A`, `NM-1000/A` and, in the Automation proof scope, `NM2-AUT-00002/A`. |
| BOM revision              | `Define a BOM revision` or `Stücklistenrevision anlegen` opens the authoring and exact-read form. Current alpha runtimes report it unavailable.                                                                                                                                                |
| Stock below a threshold   | `Which items have fewer than 10 pieces available?` or `Welche Artikel haben weniger als 10 Stück auf Lager?` prefills an exclusive threshold for an explicit warehouse selection.                                                                                                              |

Focus the search field to see examples for the selected grant and enabled modules. Choosing an example fills and focuses the field. Submit it separately with **Continue**. An incomplete Article request keeps your text and asks for the missing SKU or name below the field. An incomplete stock request can also link to the authorized warehouse form; opening it does not select a warehouse or run a search. Escape closes the conversation and returns focus to its toggle. Closing the conversation cancels pending assistance; changing scope also clears the question and its session history. Routing keeps prefills in memory and clears them when the access scope changes. A purchase preview, draft save and confirmation apply are separate actions in their existing forms.

### Business partner catalog

With `master-data.partner.read` in the selected company and organization, browse or search 25 records at a time, sorted across the results by code or name. Choose **Customer** or **Supplier** to narrow the results. The Workspace goals `Find customer NovaMotion` and `Find supplier NM-SUP` (`Finde Kunde NovaMotion` and `Finde Lieferant NM-SUP`) run that same search in the catalog. Select a partner code to read the current profile, including recorded addresses and payment terms when available. A bookmarked detail verifies its company and organization before reading again.

Scoped catalog links keep the selected role. Browser history and the profile breadcrumb return to that scoped catalog; it starts on the first page without replaying a search. Search phrases and pagination cursors stay in memory. If another scope is selected, the linked catalog waits for the company and organization in the link.

The [Master Data partner contract at Backend #525](https://github.com/erp4us-org/erp4us/blob/8b5351a7900d542a41fc4c6503615ba8a8aa1f6e/services/master-data/partner-catalog.md) defines the list and cursor. When an older owner rejects the new query, the catalog can use its bounded lookup in **Partner code** order with a single selected role. The UI labels legacy results and uses the order supplied by that lookup. **Back to browsing** clears the text and keeps the selected role. No Registry or model is required.

With `master-data.partner.register`, register a code, name and at least one role, then open the saved record. With `master-data.partner.details.write`, edit the name and, if already present, the profile's contact, currency, language and payment term. The owner checks the last read revision. After a successful write, a conflict or an uncertain response, Workspace reads the current record before another edit. Address and role changes are separate owner operations. The development `pinned-article` lane exercises the new partner workflow against the exact owner; the frozen HTTPS/OIDC lanes still exercise the legacy catalog and role denial.

### Warehouse, stock and movements

Select the verified company and organization in the header, then open **Warehouses**. Inventory browses by code prefix and its own cursor; filter the current page by name or code. A known warehouse UUID also opens the exact scoped stock and journal views for readers without catalog access. Links carry the company, organization and warehouse UUID. A link to a different verified scope asks you to select that scope in the header. If the owner has no warehouse catalog, the existing **Check stock below a threshold** remains a separate read where enabled.

With the layout write and read grants, **Create or adopt warehouse** starts a layout with an empty `GENERAL` root. Enter the existing scoped Inventory UUID to adopt that warehouse without moving its stock. Add or edit locations and choose their parent; Inventory guards deactivation and checks the latest warehouse revision for every layout write. The UI refreshes after conflicts and unconfirmed results. Inspect readback before preparing another change.

Read stock for an exact SKU and optional revision, across the warehouse or at one location. Missing balance evidence and unknown physical or held quantities remain distinct from zero and from the **unlocated warehouse pool**. Only free pool stock is eligible for the existing allocation path; warehouse totals include located stock. The separate journal pages posted movements and recorded business references without reconstructing commitments.

With Article catalog read access, find an Article by name, partial text or SKU and choose it explicitly. Use it for **Recorded stock** and movements, or choose an active bin and read its physical, held and free quantities. With `inventory.warehouse-stock.reserve`, review the exact whole-EA request, business reference and layout revision before submitting. Inventory records the allocation and shortage even when the bin can supply nothing. The reference is audit text; this decision does not post to Sales or Manufacturing.

With `inventory.warehouse-stock.reservation.read`, **Open scoped commitment** bookmarks the warehouse and reservation in the verified company and organization. The link reads the immutable allocation and any recorded settlement. With `inventory.warehouse-stock.settle`, review and submit either release (free the hold) or consumption (remove the allocated physical stock); a zero allocation can only be released. If a submission is unconfirmed, read the commitment or explicitly replay the exact reviewed decision; the original request is kept in the current review. Save the scoped link before leaving if you need to check the outcome later. If an older owner does not expose reservations, **Recorded stock** and the journal remain available where granted.

With the relevant Inventory grants, review and explicitly post a putaway, return or same-warehouse transfer. To correct a transfer, choose **Prepare full reversal** on that journal posting and supply a reason. The preview shows the verified scope, layout revision, endpoints, observed free stock and immutable movement ID. An uncertain posting retains the exact request for a separate replay during the current review. On conflict, inspect refreshed Inventory state before preparing a new movement. A confirmed posting refreshes stock and the journal where granted.

The [owner OpenAPI](https://github.com/erp4us-org/erp4us/blob/a3a42bb3d672fad46011e527a50b197c449217df/contracts/openapi/inventory-v1.yaml) and [warehouse guide](https://github.com/erp4us-org/erp4us/blob/a3a42bb3d672fad46011e527a50b197c449217df/services/inventory/warehouses-v1.md#reserve-release-and-consume-stock-at-an-explicit-location) include Inventory #531. The existing `pinned-article` development job runs the browser journey against the pinned Inventory source and a disposable MongoDB replica set with `ERP4US_WAREHOUSE_E2E=1`. When the journey passes, its `article-catalog-browser-*` artifact includes actual desktop stock and allocation, mobile journal and mobile commitment screenshots. `npm run test:e2e -- tests/warehouse.spec.ts` uses browser fixtures. The frozen compatibility workflow remains separate; real HTTPS/OIDC with the new Inventory grants is outside the development lane. Follow the owner's rollback procedure for open commitments and located stock before rolling back Inventory.

### Allocate a confirmed Sales line

Open an eligible confirmed line from **Sales orders**, then choose **Allocate confirmed line in a warehouse**. Select an active warehouse by code and name and review the exact Sales order and Inventory warehouse revisions before submitting. Read the original bin commitments and shortage on the scoped bookmark. These are historical quantities: an allocation holds stock without reducing physical stock. The linked warehouse shows current stock where permitted.

The [Inventory #535 contract](https://github.com/erp4us-org/erp4us/blob/96678f4781ea083cb949204e1f2794a987fdbb50/services/inventory/README.md#admit-a-confirmed-sales-line-to-located-stock) requires scoped `sales.order.read` and `inventory.reservation.read` for this workspace. The UI also requires `inventory.warehouse.read` to select and review the destination and `inventory.warehouse-stock.reserve` to submit an allocation.

On the same scoped bookmark, **Settle the warehouse commitment** reads the open or terminal Inventory decision. With `inventory.warehouse-stock.settle`, enter a reason and review either release (free the hold) or consumption (remove the held physical stock). The review binds the original per-bin commitments and Sales confirmation to the current warehouse revision. It shows physical, held and free changes and preserves the original shortage. A zero hold can only be released. Submit separately and check Inventory's terminal readback, including the recorded actor and time. Settlement does not cancel the order, post a Sales shipment or record Manufacturing actuals.

If either write is uncertain, read again or explicitly replay the exact reviewed request in the same scope and session. The bookmarked view only reads after reload. A missing lifecycle read on an older owner leaves the current hold status unknown and settlement unavailable. If a legacy reservation already owns the line, follow the scoped link to its original workflow. Keep the compatible Inventory owner for terminal readback and follow its rollback guidance before rolling back owner state.

`npm run test:e2e -- tests/order-admission.spec.ts` uses browser fixtures. The `pinned-article` development lane enables `ERP4US_ORDER_ADMISSION_E2E=1` against Sales, Inventory and disposable MongoDB on the development pin, which includes Inventory #535. Its `article-catalog-browser-*` artifact collects desktop review and mobile terminal readback screenshots from the live journey. The frozen compatibility workflow remains separate; joined HTTPS/OIDC with the new grants and owner operation is not covered by this development lane. See [#126](https://github.com/erp4us-org/erp4us-ui/issues/126) for scoped deep links.

### Master Data contextual help

Open **View help** from Article lookup, search, registration or details, or the Business partners catalog or profile. The shared English/German help explains how the selected company and organization affect records, which searches have limited results, and how to narrow them. The glossary distinguishes SKU from the technical Article ID and explains stock and purchasing units, partner roles, payment terms and revisions. Press Escape within the panel to close it and return focus to **View help**. Other pages and workflows remain tracked under [contextual help #127](https://github.com/erp4us-org/erp4us-ui/issues/127).

The same entry explains how to browse and compose Article classes, define reusable attributes, and find or assign Articles by classification. The shared glossary distinguishes class templates from an individual Article’s saved specification, explains what each revision preserves, and gives examples for required and optional values, unknown versus zero or No, and exact bounds and units.

### Purchasing and receiving contextual help

Open **View help** on the supplier quote, manual purchase draft, Sales reservation, material shortages or supplier confirmation page. The English/German guides explain which actions read, save a non-binding draft, approve a revision, issue a local order or post a physical receipt. The quote guide shares the stock and purchasing unit glossary and explains how to enter a price per 100. Field descriptions in the existing forms cover the price basis, the planned EUR price per piece and the quantity physically received in one delivery. Expected supply does not establish a receipt or current open balance. The same help is available when Workspace leads to these pages; existing profile and permission checks still govern every business action.

On the Sales reservation's issued result, choose **Open issued purchase review** to bookmark the exact plan and batch. On return, sign in through Workspace access and select the company and organization named by the link if needed. The review requires `procurement.purchase-order.read` in that verified scope and uses the [existing Procurement GET by plan](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/contracts/openapi/procurement-v1.yaml). It displays the matching immutable batch without issuing or sending orders to suppliers.

For the scoped NovaMotion Automation proof, **Check receipt status** in the issued result or saved review reads the [Procurement v1 receipt-status contract from Backend #456](https://github.com/erp4us-org/erp4us/blob/d70033723395aaa11552145084db14ff435b21ec/contracts/openapi/procurement-v1.yaml#L901-L931). It uses the exact saved plan, purchase order and line IDs and the same scoped `procurement.purchase-order.read` grant. The ordered, received and open quantities are as of the displayed receipt sequence and Procurement projection time. Additional receipts may still be awaiting processing. Unknown, denied, unavailable and disabled are separate from an observed zero open. A 404 cannot distinguish a missing line from a disabled owner route. This read does not change the order or establish stock or readiness.

Only the isolated Automation owner profile may opt in with `automationPurchaseReceiptStatus: true` in its existing loopback `demo-oidc.json` at `http://127.0.0.1:4200`. It requires the compatible Procurement owner with `ERP4US_PROCUREMENT_AUTOMATION_RECEIPTS=1` and the scoped Inventory receipt flow from Backend #456. Remove the flag to disable the read. No shipped profile or compatibility pin changes. `npm run test:e2e -- tests/purchase-receipt-status.spec.ts` uses browser fixtures for unknown, partial and complete observations and failure handling. [Backend #456 CI](https://github.com/erp4us-org/erp4us/actions/runs/48518145517) exercises the owner flow separately with synthetic identities. [Platform #159](https://github.com/erp4us-org/erp4us-platform/issues/159) tracks real OIDC integration for Automation receiving; joined browser proof of this read and activation in a reviewed HTTPS profile remain open.

In the existing receiving preview, choose **Open receipt checkpoint** after Inventory confirms a receipt or returns a recorded line allocation. The bookmark pins the Sales order/line, Inventory plan and issued purchase order/line in the verified company and organization. It reads the [Inventory checkpoint GET](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/contracts/openapi/inventory-v1.yaml#L357-L386) again after navigation or sign-in. It requires the existing receiving proof and both `inventory.purchase-receipt.read` and `procurement.purchase-order.receipt-source.read` in that scope. Inventory rechecks the issued source through Procurement. The link opens a line snapshot, not an individual receipt or current receiving intent. Accepted EA and sequence describe committed records at the reported Inventory observation time; current remaining quantity, stock and planned supply are separate. No write permission or new runtime setting is needed. The existing pinned receiving walkthrough exercises this path with the actual owners and real OIDC. The shortage view's fixture-only checkpoint below is a separate path.

### Saved Manufacturing runs — existing execution proof

The two saved-outcome Workspace goals use the same execution profile and read grants as the reviews below. Each opens a scoped lookup that can be reopened after sign-in. Sales reads only the selected order line. Manufacturing reads its exact assembly release, then reads completion only after a verified release. Missing, denied and unavailable evidence are distinct. The review links to the exact saved record once the owner has returned its identity. If you have only a dispatch or run ID, the owners cannot resolve it by itself; use **Execution details** on the authorized Sales result if you know the order. The lookup never browses orders, changes scope or writes.

From **Execution details** on a confirmed Sales order or the existing reservation workflow, choose **Open saved run review** after Manufacturing confirms a release. The bookmark pins the company and organization, Sales order and line, frozen plan, assembly SKU/revision and saved run ID. The [pinned Manufacturing owner](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/services/manufacturing/src/run_release/http.rs#L23-L26) has no GET by run ID alone: the review uses its existing release and completion GETs by Sales line and assembly pin and validates the expected plan and run ID before showing evidence. It requires only the existing `manufacturing.production-run.read` grant in the linked scope and the existing opt-in execution profile. Reopen or refresh the link and sign in through **Local demo access** as needed. **View help** explains planned whole pieces, accepted actuals and their provenance in English and German. Accepted actuals do not establish Inventory posting, and opening the link performs no release, completion or other write.

`npm run test:e2e -- tests/production-run-review.spec.ts` uses browser fixtures. The existing opt-in execution OIDC walkthrough (`ERP4US_EXECUTION_E2E=1` with the disposable execution proof stack) also checks the saved drive review against the owner. The standard pinned compatibility workflow does not enable that opt-in; its ordinary real OIDC lanes do not prove this Manufacturing path.

#### Saved Automation production run

Select the verified NovaMotion Automation scope and use the exact Sales order and line IDs with `NM2-AUT-00002/A` in the same Workspace lookup. The saved link pins the returned plan and run IDs. [Backend #459](https://github.com/erp4us-org/erp4us/pull/459) and [#461](https://github.com/erp4us-org/erp4us/blob/15d8f1a6f2807fc3da84693fff93729c76da95ec/contracts/openapi/manufacturing-v1.yaml#L119-L194) use the same release and completion GETs. In the owner proof for the original order line and frozen plan, the instructions and accepted actuals match: 6 EA of unrevisioned `NM2-AUT-00001` input and 3 EA of `NM2-AUT-00002/A` output. The review displays quantities, IDs and times returned by Manufacturing. Until matching completion is available, the released quantities do not establish actuals. The Sales execution panel retains its legacy product admission.

[Platform #164](https://github.com/erp4us-org/erp4us-platform/actions/runs/48568951899/job/149231569537) proves owner execution with real OIDC and retains the receipt browser checkpoints. Reopening this Automation run in Workspace through real OIDC remains follow-up evidence in the [Platform #163](https://github.com/erp4us-org/erp4us-platform/issues/163) rehearsal line; the UI browser fixtures use synthetic record IDs and times.

### Saved shipment review — existing execution proof

From **Execution details** on a confirmed Sales order, choose **Open saved shipment review** once Sales returns a saved ship-complete dispatch. The bookmark pins the verified company and organization, Sales order and line, and dispatch ID. Reopen or refresh it, use browser history, or sign in through **Local demo access** to return. The linked scope needs `sales.order.read`; if a different allowed scope is active, select the linked scope in the header.

The [pinned Sales GET](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/contracts/openapi/sales-v1.yaml#L109-L131) reads by order and line and returns the dispatch ID, which the UI matches to the bookmark. A pending request gives the planned quantity and UTC request time; shipped means that Sales accepted the matching committed Inventory posting. Missing, denied or unverified records provide no shipped quantity. **View help** explains the terms in English and German. The review only reads Sales; it never submits a dispatch or changes stock.

The [owner proof](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/contracts/dispatch-preview-v1.md) exposes one saved ship-complete dispatch per eligible synthetic line. It has no shipment-by-ID, partial-fulfillment, backorder, carrier/customer acceptance or return read. Those remain outside this review ([erp4us#51](https://github.com/erp4us-org/erp4us/issues/51), [erp4us#16](https://github.com/erp4us-org/erp4us/issues/16)).

`npm run test:e2e -- tests/shipment-review.spec.ts` exercises browser fixtures. To exercise the bookmark against Sales, use the disposable stack, port selectors and synthetic identity environment from the [pinned execution harness](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/tests/integration/execution_browser.py) with this standalone UI. Run the existing walkthrough with its execution, purchasing and receiving browser flags:

```sh
ERP4US_REAL_OIDC_E2E=1 ERP4US_EXECUTION_E2E=1 \
  ERP4US_PURCHASE_TERMS_E2E=1 ERP4US_BUDGET_APPROVAL_E2E=1 \
  ERP4US_PURCHASE_ISSUANCE_E2E=1 ERP4US_RECEIVING_BROWSER_E2E=1 \
  npm run test:e2e -- tests/preview-signin.spec.ts --grep 'production user saves'
```

The standard compatibility workflow does not enable this opt-in. Joined Platform execution remains separate.

#### Saved Automation dispatch

In the isolated NovaMotion Automation proof from [Backend #461](https://github.com/erp4us-org/erp4us/blob/15d8f1a6f2807fc3da84693fff93729c76da95ec/contracts/dispatch-preview-v1.md), select the verified Automation company and organization and enter **Show saved shipment ORDER-ID LINE-ID** (German: **Zeige gespeicherten Versand AUFTRAGS-ID POSITIONS-ID**). Choose **Open saved shipment review** in the result to bookmark the exact dispatch. The lookup and bookmark use the existing `executionPreview` loopback profile, the compatible Sales owner with `ERP4US_AUTOMATION_DISPATCH_PROOF=1`, and the scoped `sales.order.read` grant. The review accepts the confirmed revision 2 `NM2-AUT-00002/A` dispatch for 3 EA in that proof scope. Pending shows the requested 3 EA; shipped shows the posted 3 EA and the Inventory posting ID and UTC time returned by Sales. Browser fixtures cover the lookup and bookmark. [Platform #163](https://github.com/erp4us-org/erp4us-platform/issues/163) tracks the separate joined Automation proof with real OIDC.

### Article catalog and Workspace search

Open **Products** to browse the selected company's Articles without entering an ID. With `master-data.article.read`, browse by global SKU or name order and combine the SKU prefix and exact, case-sensitive name filters. Text search such as `motor` uses [Master Data `POST /v1/articles:search-page`](https://github.com/erp4us-org/erp4us/blob/a1530dae840a4179a56f95d75068d1a50d22074a/docs/development/article-classification.md#page-through-article-text-and-facets). Navigate both directions through the owner-ordered pages; exact SKU leads in any sort. Pages are live and do not report a total. A failed page can be retried at the same cursor. An older owner can still serve SKU browsing and a labeled bounded text lookup. To combine text and typed facets, open a published class revision under **Browse Article classes**.

The header accepts those same terms and routes them into the catalog. Explicit goals such as **Find article NM-1000** still open their scoped workflow. The isolated loopback `workspaceArticleSearch: true` preview shows the first page in the header and links to the full catalog search when more results exist. **Workspace conversation** keeps a short in-memory history in the selected scope and displays assistance availability separately. Only the explicit assistance action can contact the optional gateway.

Open a SKU link for the scoped detail URL. An actor with `master-data.article.register` can create an Article. With `master-data.article.rename`, edit its name explicitly; Master Data checks the current revision, then Workspace reads the record back. A conflict or unverifiable change requires retrieving the current record before editing again. The header uses the verified session display name when supplied. For scope labels it accepts optional `tenant_name` and `organization_name` on the matching verified grant; the current owner pins omit these fields and use the existing NovaMotion label or abbreviated scope IDs.

`npm run test:e2e -- tests/article-catalog.spec.ts tests/workspace-goal.spec.ts tests/partners.spec.ts` uses browser fixtures. In the pinned development lane, `tests/article-catalog-live.spec.ts`, `tests/article-assignment-live.spec.ts` and `tests/partners-live.spec.ts` exercise real Master Data reads and writes with disposable signed identities and save desktop/mobile screenshots in `article-catalog-browser`. The separate HTTPS/OIDC lane uses the frozen compatibility pin.

### Supplier quote values — exact arithmetic

The synthetic Workspace quote panel was removed with the single Workspace input ([erp4us#191](https://github.com/erp4us-org/erp4us/issues/191)). Its exact value preview remains part of the supplier quote review below.

Enter ungrouped decimals using the current Workspace language (point in English, comma in German). Changing an entry or the language invalidates the displayed preview. The fixture follows the [approved ADR 0009 value semantics](https://github.com/erp4us-org/erp4us/issues/354#issuecomment-7520124079) and the contextual examples in [SDK #108](https://github.com/erp4us-org/erp4us-sdk/pull/108): 18 integer and 6 fractional digits, with whole `EA` and `CASE`, up to 3 decimal places for `KG`, and up to 2 for `H` in quantity and basis. EUR, USD, CHF, GBP and CNY use two currency decimals. Nonterminating values appear as exact ratios. The separate synthetic net result rounds the exact line once using `half-even-v1`; an out-of-range Money result leaves the rounded amount unknown. For example, 2 CASE of 12 EA at EUR 0.45 per 100 EA yields EUR 0.108 exact and EUR 0.11 in the rounding preview. The fixture has no measured receipt, tax, FX or posting; the posted amount stays unknown.

The rounding version does not establish scoped owner policy or a wire contract.

Run `npm run test:e2e -- tests/quote-values.spec.ts` for the exact-arithmetic checks.

### Review a supplier quote — isolated owner-backed opt-in

Open **Review a supplier quote** in the Workspace goal entry or directly at `/supplier-quote-drafts`. An isolated synthetic profile with [Backend #373 at `5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0`](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/contracts/openapi/procurement-v1.yaml) may set `supplierQuoteDrafts: true` in its existing public `demo-oidc.json`. The flag changes no grants. The previews and saves need `procurement.supplier-quote-draft.write`, `master-data.article-pack-rule.read` and `master-data.partner.read` in the selected verified scope. Exact readback with either reader needs `procurement.supplier-quote-draft.read`.

Find the Article by SKU or exact name with `master-data.article.read`, and the supplier by code or exact name with `master-data.partner.read`. Choose the exact result before entering the quote reference and original terms. Master Data exposes [exact Article reads and a scoped partner list](https://github.com/erp4us-org/erp4us/blob/bf745346b0f934144d8b7a3a5d35c067872cc558/contracts/openapi/master-data-v1.yaml). The partner list has no server-side code or name filter; **Check the next supplier page** continues the search when the list is incomplete. An Article name search returns at most five matches; use the SKU to narrow a truncated result. Known IDs remain usable manually, including for a quote buyer without Article lookup permission. Pending lookups and selections clear on scope or session change. [Backend #366](https://github.com/erp4us-org/erp4us/pull/366) confirms the synthetic NovaMotion buyer already has both lookup grants.

**Preview with Procurement** shows the scoped pack-rule revision, converted stock quantity and exact and rounded amounts from the owner. **Save non-binding draft** separately submits the reviewed terms and rule revision. Editing terms or changing scope invalidates the review; a conflict requires a new owner preview. If save acknowledgement is uncertain, retry the same draft ID and command in the original verified session, or check the exact ID with read permission. A missing read does not resolve an uncertain save. The pending command is in memory; keep the displayed ID for readback after a reload or sign-in. Saved readback shows the original pack evidence even after the current rule changes. Model-assisted interpretation, when available, supplies terms for the same explicit preview and save; this profile has no provider or model tool for quotes. The joined real HTTPS/OIDC browser proof is tracked in [Platform #118](https://github.com/erp4us-org/erp4us-platform/issues/118).

By default **Preview with policy revision 2** is read-only. For the isolated writer rehearsal, also set `supplierQuoteReviewedSave: true` and [configure the compatible Procurement writer](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/docs/development/supplier-quote-policies.md). Choose **Review with rounding revision 2**: Procurement returns the half-up result (exact EUR 1.005 → EUR 1.01) and binds it to the displayed draft ID. Choose **Save non-binding draft with revision 2** to send the same terms with the opaque review token. Editing the terms, switching scope or losing authentication discards the review. A conflict requires another review and explicit confirmation. An uncertain save can be retried with the same ID and body while the original scope and verified session remain selected. After scope change, reload or sign-in, keep the displayed ID for readback in the original scope; a missing read does not resolve an uncertain save.

**Read with recorded policy** reopens the exact draft with its original revision 1 / half-even or revision 2 / half-up evidence. Revision 1 still shows EUR 1.00 for the same midpoint after a pack-rule change. Removing `supplierQuoteReviewedSave` restores the read-only revision 2 preview and retains the recorded-policy reader. To disable first revision 2 saves at the owner, remove its review-key configuration and keep the compatible owner and reader for historical readback and authorized replay. Alpha.2 and the standard revision 1 preview/save keep their existing defaults.

The browser fixture suite (`npm run test:e2e -- tests/supplier-quote-draft.spec.ts`) uses the legacy, recorded-policy and [reviewed-save](https://github.com/erp4us-org/erp4us/blob/5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0/contracts/examples/procurement/supplier-quote-reviewed-save.json) owner wire examples. The `pinned-supplier-quotes` CI job builds both owners at the exact #373 pin and exercises scoped lookup, the midpoint under both policies, stale review after a real pack-rule revision, concurrent save and replay, frozen readback and owner denials. It uses synthetic identity with actual owner HTTP responses. The joined real HTTPS/OIDC revision 2 proof is tracked in [Platform #120](https://github.com/erp4us-org/erp4us-platform/issues/120); [Backend #368](https://github.com/erp4us-org/erp4us/issues/368) can hand off proposed terms to the same explicit buyer review. With standalone prerequisites and an assigned disposable `COMPOSE_PROJECT_NAME`, run `bash scripts/rehearsal/supplier-quotes.sh "$BACKEND_CHECKOUT"` against a clean checkout of the pin. The script generates a disposable review key and removes it and the Compose project and volumes on exit.

With the same read grant, choose **Open saved supplier quote** from a saved revision 1 or 2 result. The link carries the draft, company and organization IDs and reads the frozen draft from Procurement. After a reload, sign in through **Local demo access** and select the scope named on the page if needed. Opening the link does not preview, save or issue a purchase. Configured-unit drafts continue to use their separate reader below.

#### Model-assisted terms — isolated opt-in

The [Registry contract from Backend #374](https://github.com/erp4us-org/erp4us/blob/8c466f3b1dd9404a335325d3f212e1ebe513dfea/docs/development/workspace-intent-pilot.md#supplier-quote-review-handoff-368) is additive to the existing Workspace pilot. In a reviewed isolated profile with that Registry capability and the reviewed Procurement writer, set `supplierQuoteModelAssistance: true` alongside `workspaceIntentGateway`, `supplierQuoteDrafts` and `supplierQuoteReviewedSave`. The pilot fixture flag must be off. The existing [exact ingress marker and scoped goal route](#optional-intent-pilot--off-by-default) apply. The model path also requires the same three scoped grants as a manual preview. Removing the model-assistance flag restores manual entry without changing the owner or the reviewed writer.

Enter `Review supplier quote: 2 cases of 12, EUR .45 per 100 pieces` in the workspace goal and choose **Suggest quote terms with model assistance**. The browser sends the goal text only as business input. The proposal shows the reported pack size and missing fields; `per 100` leaves the price unit unknown. **Use suggested terms in buyer review** fills editable commercial fields in the existing form. Select exact Article and supplier records, enter the supplier quote reference, and explicitly complete any missing terms. **Review with rounding revision 2** then asks Procurement for a fresh draft-specific review. If its scoped pack rule confirms 12 EA per CASE, the example yields 24 EA and an exact EUR 0.108 / rounded EUR 0.11. A pack mismatch blocks confirmation. Only **Save non-binding draft with revision 2** sends the owner-issued token back to Procurement. Reloading or switching scope discards the proposal.

The assisted cases in `tests/supplier-quote-draft.spec.ts` exercise the handoff with synthetic browser responses. The joined real HTTPS/OIDC Registry-to-buyer handoff remains to be verified under [Backend #368](https://github.com/erp4us-org/erp4us/issues/368). No shipped profile opts in.

#### Configured Article units — isolated opt-in

In the existing disposable `http://127.0.0.1:4200` profile, set `supplierQuoteConfiguredUnits: true` alongside `supplierQuoteDrafts: true`. Use compatible Master Data and Procurement from [Backend #378](https://github.com/erp4us-org/erp4us/pull/378) at `58e301dfca007695fffb9bdbe111b713d25c1765` and its [documented review-key setup](https://github.com/erp4us-org/erp4us/blob/58e301dfca007695fffb9bdbe111b713d25c1765/docs/development/supplier-quote-policies.md#opt-in-to-configured-article-units). The new path uses the existing Procurement write and Master Data partner-read grants plus `master-data.article-unit-roles.read` in the verified scope. The historical reader needs only the existing Procurement draft-read grant. The older paths still use their own grants and flags, including the legacy pack-rule read required by Registry for model suggestions.

In the existing buyer form, enter complete terms manually or transfer and complete a model suggestion. That handoff uses the Registry opt-in above; `supplierQuoteReviewedSave` is only needed for saving through the older policy-versioned route. Choose **Review with configured Article units**. Procurement checks the exact increments and returns the Article role revision, the inherited unit or pinned pack rule, the exact converted stock quantity and quoted price basis, and the half-up net. If the reported pack size differs, compare the ratio with the original quote and correct the terms or the reported size, then review again. Review performs no write. Only **Save non-binding draft with configured units** submits the unchanged reviewed terms and token. A stale review requires a fresh review and confirmation. Retry an uncertain save in the original verified context with the same ID and body; keep the displayed ID for readback after changing scope, reloading or signing in again. A missing read leaves the outcome unconfirmed.

Use **Read draft with configured units** to reopen a known ID in the original scope. The reader returns frozen evidence even after role or rule changes; the two older readers address separate records. Removing the flag disables the configured actions without migrating any draft. To stop new reviews and first saves while retaining readback and authorized retry, keep the compatible owner and remove its review-key configuration; the switch also disables first policy-versioned saves.

`npm run test:e2e -- tests/supplier-quote-draft.spec.ts` exercises the browser using synthetic responses based on the [configured draft wire example](https://github.com/erp4us-org/erp4us/blob/58e301dfca007695fffb9bdbe111b713d25c1765/contracts/examples/procurement/supplier-quote-configured-units.json). Existing UI CI retains the older pinned owner lanes. [Platform #124](https://github.com/erp4us-org/erp4us-platform/issues/124) tracks the joined runtime proof with real OIDC and both owners. No shipped profile enables the new flag.

#### Select a configured quote on a planned purchase line — isolated opt-in

With [Procurement from Backend #380 at `8f5d836706a5e6142587720154f8870320a10c98`](https://github.com/erp4us-org/erp4us/blob/8f5d836706a5e6142587720154f8870320a10c98/contracts/openapi/procurement-v1.yaml), set `plannedQuoteSelection: true` in the existing disposable `http://127.0.0.1:4200` profile. The flag defaults to off and changes no grants. The quote authoring flags above remain separate.

Open the Sales reservation's material plan and Procurement draft. The classic **Explain material shortages** workspace goal also links to that reservation from the frozen plan. Choose the exact planned SKU and material revision and select **Find saved offers**. Discovery uses the [additive read from Backend #384 at `be7646bf2b27754012d0ea10eeda7cff0ae8cc13`](https://github.com/erp4us-org/erp4us/blob/be7646bf2b27754012d0ea10eeda7cff0ae8cc13/contracts/openapi/procurement-v1.yaml) with `procurement.proposal.read`, `procurement.supplier-quote-draft.read` and `master-data.article.read`. With `master-data.partner.read`, use the existing exact supplier name/code lookup and explicitly choose a supplier to narrow the results. The owner returns at most 20 offers; the table compares saved quantities, prices and frozen net amounts. These results do not establish current validity or eligibility.

The saved-offers Workspace question uses the open reservation, or prompts the buyer to choose a confirmed order's reservation from **Sales orders**. This path also needs the existing reservation and material-plan read grants, and the Sales order read grant when starting from the list. Choose the exact planned line before searching. With the existing isolated `workspaceIntentGateway` opt-in and trusted ingress marker, the Workspace handoff uses the [deterministic Registry goal from Backend #386](https://github.com/erp4us-org/erp4us/blob/4a7eb325629614b10dfb9e29c8c8030b67da993a/docs/development/workspace-intent-pilot.md#saved-supplier-quotes-for-a-planned-purchase-line-385). It sends `allow_model: false`, the selected plan, SKU, explicit revision (including `null`), optional selected supplier and limit 20. Both paths use the same comparison. A gateway denial or outage does not trigger a second read. Without the gateway opt-in the question uses direct discovery; opening a reservation directly still supports the classic workflow. The handoff is in memory and expires on leaving the order/reservation workflow or changing scope.

After purchase terms are saved, use **Review offer** or read a known draft ID directly. Readback requires `procurement.proposal.read` and `procurement.supplier-quote-draft.read`; selection also needs `procurement.proposal.terms.write`, `master-data.article.read`, `master-data.article-unit-roles.read` and `master-data.partner.read` in the same verified scope. Review the saved Article and supplier, original quantity, converted stock quantity, price basis and exact and rounded amounts before explicitly confirming the selection.

Procurement creates a new terms revision with frozen evidence and determines whether it can follow the existing approval and issuance path. A review-only selection cannot be approved or issued on that revision. Saving ordinary terms clears selections on the new revision. Use **Read frozen quote history** with the exact terms revision to see earlier evidence, including after issuance. A `409` can indicate stale terms, stale Article evidence, a line mismatch or an issued plan; reload and review again. A `404` does not reveal whether the record exists in another scope. For an uncertain result, retry the same selection in the original session and scope, or keep the plan and next terms revision for historical readback after leaving. Missing historical evidence does not establish that the write failed.

`npm run test:e2e -- tests/purchase-issuance.spec.ts` exercises comparison, supplier filtering, errors, scope and line changes, and explicit selection through browser fixtures. The `pinned-planned-quote-discovery` UI CI job runs the classic goal and discovery against the live owners at the #384 pin with synthetic identity. Reproduce it with `bash scripts/rehearsal/planned-quote-discovery.sh "$BACKEND_CHECKOUT"` on a fresh checkout of that pin using the assigned disposable `COMPOSE_PROJECT_NAME`. [Backend CI at the earlier selection merge revision](https://github.com/erp4us-org/erp4us/actions/runs/48213173142) separately exercised selection, approval, issuance, historical evidence and replay. Joined browser evidence for this opt-in through real HTTPS/OIDC remains open.

### BOM revisions and gross material requirements — isolated opt-in

Open **Define and preview a BOM revision** below the workspace goal, enter the goal above, or open `/bom-revisions`. The selected verified scope needs `manufacturing.plan.read` to read authored revisions and preview them. Authoring additionally requires both `manufacturing.bom-revision.create` and `master-data.article.read` in that same scope.

Look up an existing Article by exact SKU and explicitly use it as the output or add it as a component. For each component choose a leaf or enter an exact existing assembly revision and whole pieces per one output EA. **Save new immutable revision** is a separate action. Manufacturing validates scoped references, exact pins and cycles. A duplicate leaves the stored definition unchanged. On acknowledgement the UI reads the exact SKU/revision; if the outcome is unknown, **Check the exact revision** performs only a read and compares the stored definition with the submitted one. An absent read does not resolve an unknown save. Changing scope or expiring the session clears the page; return to the original scope and use the exact-read form to verify an earlier save. From a stored revision, explicitly preview gross requirements for 1–1,000 output EA. This uses Manufacturing totals and establishes no stock, price, readiness or run release.

The [owner OpenAPI](https://github.com/erp4us-org/erp4us/blob/8a0b421a786b5fbae61402ad72ebb86bb2874b57/contracts/openapi/manufacturing-v1.yaml) from [Backend #349](https://github.com/erp4us-org/erp4us/pull/349) is newer than the alpha compatibility pin. Only a disposable loopback profile with that owner and its Master Data peer may set `bomRevisionAuthoring: true` in its existing public `demo-oidc.json` at `http://127.0.0.1:4200`. The flag changes no grants. Removing it disables the workflow. No public ingress, shipped profile or published pin changes.

The `pinned-bom-revisions` CI job builds both owners from the exact #349 merge and runs the upstream Manufacturing integration suite and the live browser test. The browser test opts in through public metadata and uses the real session, Article lookup, create, exact read and preview responses. It verifies a tray nested in a repair kit and cross-scope absence. With the standalone prerequisites installed and the assigned disposable `COMPOSE_PROJECT_NAME`, reproduce it from the UI root with `bash scripts/rehearsal/bom-revisions.sh "$BACKEND_CHECKOUT"` against a fresh checkout of that SHA. The script removes its Compose project and volumes on exit. `npm run test:e2e -- tests/bom-revision.spec.ts` separately exercises the browser with synthetic failure and recovery responses.

### Supplier price-list preview — off by default

The workspace link and `/supplier-prices` require existing `master-data.partner.read` and `master-data.supplier-catalog.read` in the selected verified organization. Choose a supplier from the scoped list, paste CSV and select **Preview CSV**. Only this explicit action sends the CSV to the same-origin Master Data owner. The [reviewed contract from Backend #308](https://github.com/erp4us-org/erp4us/blob/5d5e6da6b279a0f1139c7a63ed7f67a5575ab375/contracts/openapi/master-data-v1.yaml) preserves original source lines and exact proposed values and distinguishes unknown current price, missing mapping, duplicates, conflicts, invalid rows and unavailable lookups. A mapping does not establish a current catalogue price. There is no approval or write.

The current Backend compatibility pin includes this route. Browser evidence in `tests/supplier-prices.spec.ts` uses synthetic responses. For isolated loopback qualification with a compatible Master Data build and synthetic data, opt in with `supplierPricePreview: true` in the profile's existing public `demo-oidc.json`. Remove the flag to disable the preview. No shipped profile enables it.

### Optional intent pilot — off by default

The client follows the [merged Registry pilot contract at `0852182c`](https://github.com/erp4us-org/erp4us/blob/0852182cdfa7a87557be545a01f1a8eaa343d5ec/docs/development/workspace-intent-pilot.md) ([erp4us#295](https://github.com/erp4us-org/erp4us/pull/295)). The separate pilot panel was removed with the single Workspace input ([erp4us#191](https://github.com/erp4us-org/erp4us/issues/191)); questions now go to the Workspace assistant below. The `read-v1` route remains a prerequisite for the supplier quote review handoff. Exact reads use `allow_model: false`; supported paraphrases such as `Could you pull up SKU NM-1000 for me?` and `Bitte zeig den Lagerbestand unter 10 Stück.` use `allow_model: true`. Stock requires an explicit selection of the configured in-scope warehouse; only then is its UUID included as `warehouse_id`.

The client checks the response variant, interpretation source, and exact relative evidence path against the requested filter. It decodes the unchanged owner data: SKU answers carry both verified scope IDs; exact-name matches (`matches`/`hasMore`) and stock snapshots (`warehouse_id`, `unit`, `threshold`, `observed_at`, `rows`) are owner-scoped and need not repeat those IDs. Any contradictory scope, wrong filter or malformed result is rejected. An empty recorded stock snapshot, missing stock evidence, and stale stock evidence have separate outcomes. Evidence drill-down checks the current browser credential and scope; the destination still performs its own authorized read.

**Isolated Platform handoff** ([Platform #68](https://github.com/erp4us-org/erp4us-platform/issues/68), [restricted profile #72](https://github.com/erp4us-org/erp4us-platform/issues/72)): default nginx, the development proxy and Compose have no Registry pilot route. The optional [Registry image candidate](https://github.com/erp4us-org/erp4us/blob/21b1b57d5a4d6fa2bff66930161309b688ffc884/docs/development/registry-runtime-candidate.md) is separate from the seven business images. Its isolated image smoke uses HTTP fixtures. The remaining prerequisite is a reviewed profile that connects private ingress to Registry's loopback listener and makes both real owner APIs reachable at literal, nonzero loopback sockets **inside Registry's network namespace**. Compose bridge DNS names cannot satisfy that contract. Before opting in:

1. Select the Registry artifact by source SHA, successful canonical CI run and attempt, artifact ID and digest. Supply the verified issuer JWKS, identity policy, observer approval and Registry MongoDB configuration. Mount the actual owner socket configuration read-only through `ERP4US_WORKSPACE_INTENT_CONFIG`. Use synthetic data and existing scoped grants in an isolated no-egress profile; omit `model` for the deterministic proof. Any separate model proof uses the documented no-upstream loopback fixture. Keep Registry, owner and model listeners private.
2. At the trusted UI ingress, handle only the exact `/v1/workspace/goals` route: pass `POST` to that Registry preserving method, body, bearer, scope headers and response status/`Cache-Control: no-store`; do not log the question or identity headers. Registry implements `POST`, so the ingress must separately answer an unauthenticated `HEAD` with `204`, `Cache-Control: no-store`, and `X-Erp4us-Workspace-Intent-Contract: read-v1` only while the matching Registry route is wired in that profile. Do not attach this marker to catch-all or default routes. The marker identifies route wiring; access and owner/model availability are determined by the actual POST response.
3. Qualify through the browser on the existing reviewed loopback UI/OIDC origin, including exact and assisted DE/EN reads, denial/foreign scope, explicit warehouse, classic fallback and evidence drill-down. Set `workspaceIntentGateway: true` in that profile's public `demo-oidc.json` only for isolated qualification/opt-in. The browser probes the exact same-origin path per send without question, bearer, scope, cookies or referrer, rejects redirects for both methods, and requires the versioned marker before POST. Remove the flag and ingress wiring to roll back; Registry can remove the pilot entirely by dropping `ERP4US_WORKSPACE_INTENT_CONFIG` and restarting.

The real OIDC browser lanes check that **Continue** reads Master Data through the classic goal path while assistance is off and sends no request to `/v1/workspace/goals`. The independent browser fixture path still requires `workspaceIntentFixture: true` and `X-Erp4us-Workspace-Intent-Fixture: 1` on `HEAD`. The flags are mutually exclusive. The backend's `tests/integration/workspace_intent.py` exercises the Registry HTTP handler, actual scoped owner reads and a disposable loopback provider. A browser read through Registry still needs the Platform profile above.

### Workspace assistant — optional read-only chat

Select a verified company and organization and enter `motor` in the compact Workspace field to search the catalog. Open the central search (Ctrl K or `/`) and type a question; choose **Ask Workspace** in the results, or press Enter for a question that matches no known goal, and the conversation opens in the same dialog. Pressing Enter on a search term still runs classic search or opens a known goal. The assistant shows a plain-text model response (or states that it was withheld) and separately shows owner evidence. Scoped Article and partner links read the current record again under the destination's permissions. **Browse Articles without AI** stays available with the Article read grant. Registry recognizes exact queries such as `Find article NM-1000` without a model, including on an AI-off Registry. This chat does not provide the warehouse or material-plan selectors; their direct workflows remain available.

The last ten turns stay in memory while the same identity and scope are selected, including when the panel is collapsed. Closing cancels pending browser work; Back or Escape leaves the conversation, then closes the dialog and returns focus to the search trigger. **Cancel question** keeps the question available for an explicit retry. **Clear conversation**, credential changes and company/organization switches discard prior turns as applicable. Registry accepts one question per call. The browser sends no transcript or model session ID and uses the gateway's default scoped budget bucket; clearing the panel does not reset the backend budget. A budget or provider failure is shown from the current request, apart from permission denial or a missing route.

The **off-by-default** `workspaceAssistant: true` flag selects chat in the existing panel. It is supported in the approved loopback profile and in [administrator-served same-origin HTTPS/OIDC metadata](docs/workspace-https-runtime.md#assistant-and-ai--models-ingress). The [Registry #545 contract and loopback profile](https://github.com/erp4us-org/erp4us/blob/c0bc426ca01952733c1ad91529abfbee16a58698/docs/development/workspace-intent-pilot.md#model-assisted-read-only-assistant-assistant_v1-516) and its implemented [request/result types and router](https://github.com/erp4us-org/erp4us/blob/c0bc426ca01952733c1ad91529abfbee16a58698/services/registry/src/workspace.rs) define the wire behavior. A trusted same-origin ingress must route exact `POST /v1/workspace/goals` to private Registry and serve `HEAD` on that path with `204` and `X-Erp4us-Workspace-Assistant-Contract: assistant-v1` only when the matching Registry route is enabled. The older `read-v1` pilot and all fixture opt-ins remain loopback-only. The Angular loopback development proxy enables the assistant route only with `ERP4US_WORKSPACE_REGISTRY_PORT` set to the compatible local Registry port. Remove the flag and route wiring to roll back.

The `pinned-article` lane uses the real pinned Registry and Master Data with disposable MongoDB, synthetic signed identities and a free `loopback_no_upstream` mock provider. The static compatibility workflow's [isolated HTTPS south profile](docs/workspace-https-runtime.md#qualification-and-promotion) joins real Keycloak and Master Data with the Registry #586 development source and a credential-free loopback mock; north has assistance off. The mock derives its answer from the returned record. `npm run test:e2e -- tests/workspace-assistant.spec.ts tests/workspace-models.spec.ts` uses browser fixtures. Screenshot JSON identifies each setup and records the UI SHA and viewport.

### Administration → AI & Models

Where the Registry host opts in to editable routing, **Assistant routing**
shows saved and active profiles separately. With the additional scoped
`registry.workspace-model.policy.write` grant, choose among the host's eligible
mock profiles for the Workspace assistant and optional deep reasoning. Use
**Save routing** to send the observed revision and the full selection. A
disabled policy can retain profiles for later reactivation. Reopen
`/administration/ai-models` to read the current policy in the verified scope.
After a conflict or unconfirmed save, **Read current routing** reads Registry
without resending the edit. Review is required when the loaded host
configuration changes or a saved choice is no longer eligible.

See the [Registry v1.1 contract](https://github.com/erp4us-org/erp4us/blob/2f374404ce21b405cd0099e9145c2f76b3d0694e/contracts/openapi/registry-workspace-models-v1.yaml),
[reviewed request and readback](https://github.com/erp4us-org/erp4us/blob/2f374404ce21b405cd0099e9145c2f76b3d0694e/contracts/examples/registry/workspace-model-policy-v1.json)
and [host opt-in](https://github.com/erp4us-org/erp4us/blob/2f374404ce21b405cd0099e9145c2f76b3d0694e/docs/development/workspace-intent-pilot.md#editable-assistant-routing).
This mode leaves fast and embedding unrouted. Endpoints, credentials, prices
and budget stay host-managed. Classic Workspace search works with routing off.
For local source rehearsal use `ERP4US_WORKSPACE_REGISTRY_PORT` with a disposable
loopback Registry. The existing [HTTPS lane](docs/workspace-https-runtime.md#assistant-and-ai--models-ingress)
checks the exact Registry and joined OIDC scope; there is no policy route on the
stock static ingress without an operator overlay.

With `registry.workspace-model.admin` in the selected company and organization, open **Administration → AI & Models** (`/administration/ai-models`). The scoped Registry [#556 status API](https://github.com/erp4us-org/erp4us/blob/1bbfa3b51f650940fdb31ddf307943171c64f6a9/contracts/openapi/registry-workspace-models-v1.yaml) supplies the four effective role selections, local usability, whether the host file changed, and the shared EUR ledger. **Consumed**, **Reserved** and **Remaining** are exact Registry amounts. When accounting is unknown, the page displays the owner's reason and leaves balances unset. The warning comes from Registry's threshold over consumed and reserved amounts.

The host file becomes effective on Registry restart. The UI shows only the redacted credential-reference kind when the owner supplies one. **Test mock connection** appears only for eligible profiles and requires an explicit action. Registry sends a fixed synthetic probe to its configured loopback mock. The probe changes neither configuration nor budget. Older or unavailable owners show unavailable status, and a missing grant or incompatible selected model scope is denied. The separate `platform.health.read` diagnostics status remains available under its existing permission.

## Article search preview

The direct `/search` form also accepts a bare SKU. It shows the interpreted filter, selected organization and links to matching records. The Article search provider landed in [backend #222](https://github.com/erp4us-org/erp4us/pull/222); the dedicated Article lane exercises it on the current reviewed backend pin. No AI or external provider is used.

From **Products**, choose **Find Articles by name** and enter the stored name as-is, with no search phrase. Both entry paths use the same scoped owner read and result view.

When an exact-name answer shows several Articles, choose one of the displayed SKUs or enter `Only SKU NM-1000` / `Nur SKU NM-1000` in the answer's follow-up field. The original filter stays visible. Master Data rechecks access and the exact Article ID; the answer narrows only if the SKU, name and revision still match. Clear the context explicitly or with Escape in the follow-up controls. Editing the original query, changing access context, navigating away or reaching two minutes also discards it.

## Stock below a threshold

The global question and **Check stock below a threshold** (`/stock-threshold`) use the same form. Select the configured warehouse, review the exclusive whole-piece threshold, then check available stock. The answer displays the Inventory snapshot time and exact SKU/material revision. Zero available is a recorded value; physical and held values appear only when supplied together. No recorded balances, recorded balances that do not match, access denial, too many balances, and stale evidence have separate outcomes. Inventory's `503` combines stale, inconsistent and unavailable snapshots, so it cannot identify which one occurred. Where the selected scope also permits Article search, **Find Article by SKU** opens the existing authorized lookup. Any name or record link comes from Master Data; its Article record revision is distinct from the Inventory material revision.

The feature is off by default. In a disposable, reviewed opt-in runtime only, configure the [Inventory owner at the reviewed backend main revision](https://github.com/erp4us-org/erp4us/tree/df0bfa1d991e2208ded5bb0c14be016b715d23e5/services/inventory#proposed-stock-threshold-answer), provision its stock-threshold index, and assign `inventory.stock-threshold.read` in the verified scope. The existing loopback `demo-oidc.json` may then supply `stockThresholdWarehouse` with the exact canonical `tenant_id`, `organization_id`, and `warehouse_id` from that owner configuration. The browser only offers the warehouse if the selected verified grant matches both scope IDs. The existing same-origin Inventory proxy serves the read. Remove the configuration field or revoke the grant to disable it. `tests/stock-threshold.spec.ts` uses browser fixtures; the pinned backend's `tests/integration/inventory.py` contains real MongoDB/HTTP authorization and negative tests.

The opt-in browser check runs both entry paths and a wrong-warehouse denial against the real owners. In the isolated stack at that same backend revision, seed `NM-1000/A` with zero available and physical pieces, `NM-EXACT` with ten pieces in scope, and `NM-FOREIGN` with zero pieces in another organization. Use an otherwise unused `127.0.0.1:4200`, point `ERP4US_PORT` and `ERP4US_INVENTORY_PORT` at the local owners, and supply a valid synthetic bearer and scope IDs via `ERP4US_STOCK_THRESHOLD_TEST_TOKEN`, `ERP4US_STOCK_THRESHOLD_TEST_TENANT`, `ERP4US_STOCK_THRESHOLD_TEST_ORGANIZATION`, and `ERP4US_STOCK_THRESHOLD_TEST_WAREHOUSE`. Run `ERP4US_STOCK_THRESHOLD_E2E=1 npm run test:e2e -- tests/stock-threshold-live.spec.ts`. The test supplies opt-in metadata and a synthetic sign-in provider. The session and stock responses come from the backend.

## Frozen material shortages

On a Sales line reservation with a saved plan, choose **Open saved material plan** to bookmark the exact order, line and Inventory plan in the verified company and organization. The detail uses the existing [Inventory plan GET](https://github.com/erp4us-org/erp4us/blob/3209652cbfbbbcc7ec560da83f0fae2a3aee682e/contracts/openapi/inventory-v1.yaml#L83-L110) with `inventory.material-plan.read` and checks the returned plan ID before displaying it. The requested, reserved and uncovered quantities describe the saved netting snapshot; current availability and readiness are unknown from it. Reopen or refresh the URL, use browser history, or sign in through Workspace access to return to the same scoped record. The detail only reads; planning and downstream actions remain on the reservation.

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

Review the line and unresolved supplier and price before choosing **Save draft**. The preview creates no record, and saving creates a non-binding draft. **Open saved draft** links to the draft ID and the verified company and organization. Reopen or refresh the URL, or return via browser history, to read the same draft from Procurement. Sign in through Workspace access to return to the link. If you have `procurement.manual-draft.read` in the linked scope but another scope is selected, select the linked company and organization in the header. A scope without permission is denied. Older links without scope use the current verified selection; switching scope requires an explicit retry. Opening the link never previews, saves or issues a purchase.

The Manufacturing/Sales/Procurement compatibility lane runs `tests/manual-purchase-live.spec.ts` against the pinned owners with synthetic identity. `tests/manual-purchase.spec.ts` uses browser fixtures, including the sign-in callback with a synthetic provider.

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

Follow [Spartan first](docs/design/README.md#spartan-first) for new and changed UI. Check the [component catalog](https://spartan.ng/components/) and `libs/ui` before creating controls. Replace equivalent custom implementations incrementally as their workflows change.

| Pattern                        | Example                            | Usage                                                                                                                                                                                                                                                                      |
| ------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page frame                     | `/products`                        | Use `erp-page-heading` with translated title, summary and typed breadcrumb keys (shown in the breadcrumb bar). Project toolbar links and buttons.                                                                                                                                                        |
| Buttons, controls and fields   | `/sales/quotations`                | Use `hlmBtn` on native buttons and action links, default for the primary action and `variant="outline"` for secondary actions. Use Helm fields with labels, required state and error descriptions. Hide decorative icons from assistive technology. |
| Forms and sections             | `/products/new`                    | Use typed Reactive Forms, explicit fieldsets and legends. `erp-feedback` provides a text status; return focus to the invalid field and preserve form data on service errors.                                                                                               |
| Lookup, empty and error states | `/products` and `/products/:id`    | Use `erp-section` and `erp-feedback`. Treat unsupported lists differently from real empty results. `ListQuery` and `ListPage` are extension contracts, not an implemented data grid.                                                                                       |
| Dense tables                   | `/sales/orders`                    | Use `erp-record-list` with Helm Table, named column headers, sorting and responsive rows. For special table structures use Helm Table in `erp-table-scroll` with an accessible name and row and column headers. |
| Entity details                 | `/products/:id`                    | Use the page frame and an `erp-section` with a definition list for read-only properties. Keep revision separate from the business identifier. Do not invent lifecycle or tabs when no service data supports them.                                                          |
| Contextual panel               | **View help** in the Products area | Register an ID, localized title and approved component; choose it through route metadata. Add permission requirements when the service/session interface exists. The panel stacks instead of overlaying small screens.                                                     |

## Design and locale

Canonical assets and tokens live in [`public/brand`](public/brand). Inter and JetBrains Mono (SIL Open Font License) are bundled locally for the initial Latin locales. Site CSS may use the system fallback. Use `--ink`/`--muted` on surfaces, `--on-accent` on a primary fill, and `--edge-strong` for control boundaries. Don't use the decorative `--edge` as the only control boundary. The adjusted light primary and muted text improve contrast; semantic colors always accompany text or an accessible label. Breakpoints are 760px for navigation and 1080px for the contextual panel, expressed in media queries because CSS custom properties cannot be used there. Use logical properties and test long strings.

Keep new strings in `src/messages.ts`; English is the source and fallback and German must provide the same keys. For new business formats pass the locale to `Intl`, with explicit currency and time zone where relevant; money and quantities are exact strings on the wire. Share only public resources with optional localization tooling. No translation or AI provider is used at runtime.

Storybook can help validate interactive component variants independently once a second module needs shared complex controls. For now the runnable routes and Playwright fixtures cover actual use without a second build pipeline. Defer autocomplete, dates/decimal/currency widgets, tabs, dialogs, grids, timelines and other complex patterns until they have an API-backed consumer. Prefer native controls or CDK primitives when they arrive.

## Accessibility and layout tests

`tests/shell.spec.ts` checks the light workspace, scoped preferences, dark desktop and light mobile Article pages, and the mobile notification drawer with axe, keyboard focus, reflow and access to the footer after the content. These are synthetic browser fixtures without pixel baselines; review visual changes with running screenshots in the PR. Automated rules do not certify WCAG conformance.

## Website walkthrough recordings

From a clean checkout of the revision to record, use Node from `.nvmrc`. On Linux, install the Playwright browser and system dependencies, then run:

```sh
npm ci
npx playwright install --with-deps chromium
npx playwright test --config playwright.walkthrough.config.ts
```

The recorder starts the actual Angular app on `127.0.0.1:4200` and refuses to reuse an existing server. It uses a fresh English, light-mode Chromium context at 1280×800 and fixed synthetic browser fixtures. Session setup runs off-camera; no backend, identity provider, account or customer data is needed. Use the same Node, Playwright and OS for comparable rendering; timing, generated draft IDs and encoding can still vary.

To select the [#204](https://github.com/erp4us-org/erp4us-ui/issues/204) recordings, run:

```sh
npx playwright test --config playwright.walkthrough.config.ts \
  'workspace-search|novamotion-purchasing' --output dist/walkthrough/workspace
ERP4US_WALKTHROUGH_EXECUTION=1 npx playwright test \
  --config playwright.walkthrough.config.ts novamotion-execution \
  --output dist/walkthrough/execution
```

The execution selection uses the existing execution proof origin `127.0.0.1:14200`. The two NovaMotion scenes use the same synthetic order and plan selectors. Purchasing reads a frozen shortage, follows the issued purchase link and checks two fixture receipt snapshots. Execution opens a saved production run and dispatch. The order and frozen plan already exist when recording starts. Approval, issuance, receipt posting, production writes and dispatch submission are outside these recording paths. The fixtures are modeled on [Platform #164](https://github.com/erp4us-org/erp4us-platform/pull/164) and [#166](https://github.com/erp4us-org/erp4us-platform/pull/166); the [successful hosted rehearsal](https://github.com/erp4us-org/erp4us-platform/actions/runs/48592217937/job/149314965061) is separate live owner evidence and supplies no media. It prepares the Automation transitions through owner APIs before the relevant browser checkpoints. The Workspace Automation execution paths used here review saved outcomes; there is no verified joined browser recording of the full order-to-shipment chain.

Each successful capture under `dist/walkthrough/` contains:

- `walkthrough.webm`: silent WebM with on-screen English captions; no conversion needed.
- `poster.png`: a representative frame of the result or review.
- `transcript.md`: the caption text in viewing order.
- `provenance.json`: scenario version, Git commit, UTC recording date, browser, viewport and locale.

Each recording run replaces the previous output under `dist/walkthrough/`. The committed captures and media metadata are in [`docs/demo-recordings/`](docs/demo-recordings/):

- [`workspace-search-v2`](docs/demo-recordings/workspace-search-v2) shows typo-tolerant Article search and reopens its scoped direct link. It replaces [`global-article-search-v1`](docs/demo-recordings/global-article-search-v1) for the website; the older exact-SKU capture is retained as historical evidence.
- [`novamotion-purchasing-v1`](docs/demo-recordings/novamotion-purchasing-v1) shows the frozen shortage, issued purchase review, and partial and complete receipt observations.
- [`novamotion-execution-v1`](docs/demo-recordings/novamotion-execution-v1) uses Workspace to open the saved Manufacturing run and Sales shipment reviews.
- [`manual-purchase-draft-v1`](docs/demo-recordings/manual-purchase-draft-v1) shows the natural-language workflow from [UI #16](https://github.com/erp4us-org/erp4us-ui/issues/16): preview, explicitly save a non-binding draft, and reopen it. The fixture accepts only the expected preview, save and reopen requests; no purchase is issued.

The [Platform scenario inventory (#19, delivered by #20)](https://github.com/erp4us-org/erp4us-platform/pull/20) tracks separate live owner evidence. These captures demonstrate Angular behavior against browser fixtures. Recording does not publish artifacts; website integration is tracked in [Pages #20](https://github.com/erp4us-org/erp4us-org.github.io/issues/20) and [draft PR #21](https://github.com/erp4us-org/erp4us-org.github.io/pull/21).

## Contributing and license

Follow [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [GOVERNANCE.md](GOVERNANCE.md), including the DCO and required CI gates. Use [the central issue tracker](https://github.com/erp4us-org/erp4us/issues) for strategic requirements and link component implementation issues. Code is licensed under [Apache-2.0](LICENSE); bundled assets retain their respective notices and licenses. Report vulnerabilities according to [SECURITY.md](SECURITY.md).
