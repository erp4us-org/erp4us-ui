# Workspace HTTPS runtime configuration

Use the [Platform installation guide](https://erp4us-org.github.io/docs/install/).
Platform selects the public Workspace origin and Keycloak realm issuer.
Only public sign-in settings belong in `demo-oidc.json`.
The optional `workspaceAssistant`, `workspaceNotifications`, `workspaceAttention`
and `workspacePreferences` flags grant no access. Enable a feature only with
its matching service and protected ingress routes. Keep bearer and selected
scope intact and let the owner validate both.

## Platform contract

1. Terminate TLS at the trusted Workspace ingress and route the exact Workspace host to the private UI listener on port 8080. Forward `/local-access`, `/auth/callback`, `/demo-oidc.json`, assets and the existing same-origin owner paths unchanged. Keycloak uses its own canonical public HTTPS URL and valid TLS. Keep owner listeners, stores and Keycloak administration private.
2. Set `ERP4US_UI_PUBLIC_OIDC_FILE` to the absolute path of a readable, administrator-managed file for this ingress. The [OIDC overlay](../runtime/compose.oidc.yaml) mounts just this file read-only at `/etc/erp4us/public/demo-oidc.json`; nginx serves it on the exact same-origin `/demo-oidc.json` path with `Cache-Control: no-store`. The ingress must preserve that response and must never route the path to uploads or user-controlled content. Do not mount credentials or TLS keys into Workspace.

   ```json
   {
     "workspaceOrigin": "https://erp4us.cloud",
     "issuer": "https://auth.erp4us.cloud/realms/erp4us",
     "clientId": "erp4us-workspace"
   }
   ```

   The HTTPS object requires these three keys and allows the optional booleans `workspaceAssistant` and `workspaceNotifications`. Each is off when omitted or `false`. A wrong type or any other key, including a loopback gateway, preview or fixture key even when false, invalidates the file. `workspaceOrigin` must equal the browser's exact canonical HTTPS origin; `issuer` is a canonical HTTPS origin followed by `/realms/<realm>` (letters, digits, underscores and hyphens, beginning with a letter or digit). Both accept dotted DNS names and optional non-default ports. Use lower-case ASCII DNS names (ASCII Punycode for international names), no credentials, extra path, trailing slash, query, fragment, wildcard or URL normalization. Sign-in remains unavailable if the file is absent, invalid, oversized, unavailable or redirects. The browser does not take configuration from URLs, storage or discovery. It does not show the local credential input or activate local proof flags in this mode.
3. Configure `erp4us-workspace` as a public Keycloak OpenID Connect client, with authorization code flow and S256 PKCE, without implicit flow, password grants or a browser client secret. Keep the existing resource audience mapper (`erp4us-master-data` in the alpha fixture). Configure only these exact values for the example:

   | Keycloak setting | Value |
   | --- | --- |
   | Web Origins | `https://erp4us.cloud` |
   | Valid Redirect URIs | `https://erp4us.cloud/auth/callback` |
   | Valid Post Logout Redirect URIs | `https://erp4us.cloud/local-access` |

   Retain Keycloak's authorization response `iss` parameter. The browser binds the PKCE transaction to the exact Workspace origin and issuer, verifies `iss` before code exchange, and uses the configured realm's fixed authorization, token and logout paths. Redirect destinations are derived from the verified Workspace origin. No wildcard or CORS change is needed at the UI/API ingress.
4. Configure the owners' existing trusted issuer, audience, issuer JWKS and subject-to-scope bindings from the same realm. Owners continue to verify tokens and enforce permissions, tenant and organization; the public file grants no access. Restart affected services when replacing mounted files and start a fresh sign-in after switching installations.

Only the Workspace image needs this code change. The existing pinned Keycloak image accepts the installation-specific hostname, TLS and realm/client configuration. The published Master Data image accepts the matching issuer and JWKS without rebuilding. The other business images use the existing owner identity inputs and same-origin routes; no image code change is indicated by this contract. The two-domain test below exercises Master Data; full-set qualification remains with pinned compatibility CI and Platform intake.

Omitting `workspaceOrigin` retains the two explicit loopback development pairs: `http://127.0.0.1:4200` with `https://127.0.0.1:9443/realms/erp4us-preview`, and `http://127.0.0.1:14200` with `https://127.0.0.1:19443/realms/erp4us-execution` and `executionPreview: true`. Keep using the documented `npm start` source path for local development. The published alpha.1 digests remain unchanged; rolling back to that Workspace digest requires its matching loopback profile.

### Assistant and AI & Models ingress

For [Platform #211](https://github.com/erp4us-org/erp4us-platform/issues/211), set `"workspaceAssistant": true` only in the reviewed isolated HTTPS profile, with the compatible Registry loaded and private. The [Registry v1.1 contract at `2f374404`](https://github.com/erp4us-org/erp4us/blob/2f374404ce21b405cd0099e9145c2f76b3d0694e/contracts/openapi/registry-workspace-models-v1.yaml) extends the status and connection-test operations with optional [editable assistant routing](https://github.com/erp4us-org/erp4us/blob/2f374404ce21b405cd0099e9145c2f76b3d0694e/docs/development/workspace-intent-pilot.md#editable-assistant-routing). Provider endpoints, profiles, credentials and the ledger remain host-managed. The public file contains no provider URLs or authorizations.

| Exact same-origin method and path | Ingress action |
| --- | --- |
| `HEAD /v1/workspace/goals` | Return `204`, `Cache-Control: no-store` and `X-Erp4us-Workspace-Assistant-Contract: assistant-v1` only for an installed compatible route. The browser sends no bearer, scope, cookie, referrer or question on this request. |
| `POST /v1/workspace/goals` | Route unchanged to private Registry; preserve the verified bearer, selected scope headers, response status and `Cache-Control: no-store`. The browser does not follow redirects. |
| `GET /v1/admin/workspace-models` | Route unchanged to private Registry, before the general `/v1/admin/**` diagnostics route. The distinct scoped `registry.workspace-model.admin` grant is mandatory, and a loaded model scope must match. |
| `GET` and `PUT /v1/admin/workspace-models/policy` | Opt into this exact route on the private operator interface only. Registry requires the same scoped admin grant and the host opt-in. PUT additionally requires `registry.workspace-model.policy.write`; forward the complete JSON including `expected_revision` unchanged and preserve owner errors including 403, 409, 422 and 503. |
| `POST /v1/admin/workspace-models/{role}/connection-test` | Same Registry and scope policy, only for the four role values in the contract. Forward the empty body; preserve 401/403, 409 and 429. Registry permits only an explicitly enabled, free, credential-free loopback mock. |

Forward bearer and selected `X-Erp4us-Tenant` and `X-Erp4us-Organization` to Registry only on the exact protected routes. Preserve `Cache-Control: no-store` on owner responses. Route `/administration/ai-models` to the Workspace SPA. No opt-in flag is required for model administration: navigation uses the verified Registry grant in the selected scope, and Registry enforces that grant and the configured scope. Owner outages and missing routes leave evidence unavailable. Never publish the model administration API or mock directly. Scope or account changes discard the browser's prior model snapshot, pending work and assistant conversation.

Remove `workspaceAssistant` and the goals ingress wiring to roll back chat; classic search and direct owner routes remain available. To stop browser edits while retaining policy reads, withdraw the scoped write grant. Removing ingress or rolling back Workspace does not clear a saved policy: disable routing explicitly at Registry if required and retain its database, host configuration and ledger. No provisioned deployment opts in here.

## Qualification and promotion

Use the required hosted HTTPS profiles when they cover the selected inputs and scope. To reproduce a failure or fill a gap those profiles leave open, run the local HTTPS proof on a disposable Linux amd64 daemon with pinned Node, dependencies from `npm ci`, Python 3, OpenSSL, NSS `certutil`, Docker Compose, a private `TMPDIR` and a disposable project. Supply an exact checkout of Backend `ca5dd67427c47979666f21918966fcad0c78661d`. Load the selected Workspace image and anonymously pull the immutable Master Data and Playwright references in [`compose.https-smoke.yaml`](../runtime/compose.https-smoke.yaml) and the MongoDB reference in the pinned Backend `compose.yaml`.

Both hosted OIDC lanes and the HTTPS profiles use the identity selection from [Backend #508](https://github.com/erp4us-org/erp4us/pull/508), independently of the business-service pin. For local reproduction, use the [workflow's identity verification](../.github/workflows/backend-compatibility.yml) at its exact `IDENTITY_OWNER_SHA`: confirm the owner selector reports `qualified=true`, verify provenance, and pull the Linux amd64 digest. Export that digest reference as `ERP4US_IDENTITY_IMAGE`. The HTTPS script checks that each profile runs those same local image bytes.

```sh
ERP4US_UI_RUNTIME_IMAGE=erp4us-ui-runtime:local \
  bash scripts/rehearsal/https-runtime.sh "$BACKEND_CHECKOUT"
```

The script uses two independent synthetic DNS pairs and private Compose networks without published ports. Chromium trusts each fixture CA in a disposable NSS database and performs normal certificate validation. It uses real Keycloak, nginx and published Master Data with a disposable MongoDB data directory in tmpfs for OIDC code exchange, logout and account switching, classic Article registration/search/detail, and owner role and scope denials. Separate browser assertions substitute invalid config responses. The project is removed with `docker compose down --volumes`.

The existing [backend compatibility workflow](../.github/workflows/backend-compatibility.yml) runs the two HTTPS profiles after the static real OIDC lane on the same loaded Linux amd64 Workspace image. North keeps the published Master Data digest. South uses the published Master Data image, verified by digest in the same attempt, from Backend `67df1e078463d23f984828bdbb4d7b40490836af` to exercise partner search, scoped classification catalog reads and a foreign-organization denial through actual HTTPS/OIDC. The classification catalogs start empty. The static routing smoke separately checks forwarding of all four UI classification read paths. To reproduce the expanded proof locally, check out that exact Backend revision and supply its Linux amd64 Master Data image via `ERP4US_PARTNER_SEARCH_IMAGE` with the matching `org.opencontainers.image.revision` label. The script checks the running container image ID. Partner registration for seeding and classification read are granted solely to the disposable south fixture.

The south source rehearsal also accepts `ERP4US_HTTPS_REGISTRY_CHECKOUT` pointing to Registry #586 at `2f374404ce21b405cd0099e9145c2f76b3d0694e` and `ERP4US_HTTPS_REGISTRY_BINARY` pointing to its Linux amd64 `cargo build --locked -p registry` result (build with the runner's Ubuntu 24.04/glibc toolchain). Supply a clean, matching Workspace image labeled `org.opencontainers.image.revision` and the same south Master Data/Keycloak inputs. The existing CI job builds this optional development Registry separately; standard images and frozen owners remain pinned. The fixture's internal Compose network, scoped disposable MongoDB role and fixed loopback mock keep test calls private. North keeps classic-only metadata. South checks revision conflicts, read-only and denied operators, saving and reopening routes, classic search with routing off, assistant evidence and the linked owner record, budget and an explicit mock connection test. Invalid metadata/issuer cases are separate negative browser tests. `workspace-https-assistant-*` CI artifacts contain screenshots and setup metadata. This is disposable development evidence; Platform #211 still qualifies the selected Platform ingress and owner set.

Use the exact PR attempt's runtime and scan artifact IDs, manifest/config digests, source commit, backend SHA and verification results for review. The eligible candidate is assembled only on canonical `main` after the complete gate. See the [alpha.2 candidate handoff](workspace-runtime-promotion.md#selected-https-workspace-candidate-for-alpha2--ui-117) for the canonical input and read-only dry run. Publishing the image or updating Platform's product pin requires separate authorization.
