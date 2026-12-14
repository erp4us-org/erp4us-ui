# Owner interface requests from the Workspace UI

The Workspace UI needs these owner interfaces to finish screens without inventing data. Everything below is a **proposal from the UI**; owners decide paths, names and permissions in their contracts. Each request states the actor's decision, the minimum data, the permission and the error semantics the UI handles. Existing interfaces are listed in [the administration gap register](administration-backend-gaps.md).

Common rules for every request:

- Same-origin `GET` reads with `Cache-Control: no-store`; JSON bodies bounded in size; opaque cursors for paging.
- `401` without a valid token, `403` without the permission, `503` when the owner cannot observe; the UI shows denied and unavailable separately.
- Observations carry `observed_at_unix_ms`; when freshness is bounded, also `expires_at_unix_ms`. The UI never extrapolates an expired observation.
- Platform permissions (`platform.*`) take no tenant headers; tenant-scoped reads require `x-erp4us-tenant` and `x-erp4us-organization`.
- No secrets, payloads or raw log text in any response.

## 1. Session lifetime (Identity / Master Data, Platform realm policy)

**Decision:** "How long can I keep working before I must sign in again?" (erp4us#191 14 Dec, UI #282). The footer may only show a countdown from an authoritative deadline.

- Proposal: extend `GET /v1/session` with `session_expires_at_unix_ms` (absolute SSO maximum) and `idle_expires_at_unix_ms` (idle deadline at the time of the read), both nullable when the realm does not enforce them.
- Platform: document the realm's SSO idle and maximum lifespans and confirm that a `prompt=none` authorization request returns a code while the SSO session is alive. The UI uses this to restore a session after a reload without storing tokens.

## 2. Assistant routing policy (Registry Workspace gateway)

**Decision:** "Can my question be answered by the assistant, or only by classic search?" One input and one submit action; routing is automatic (erp4us#191 14 Dec, #235, #248).

- Proposal: `GET /v1/workspace/assistant-policy` in the selected scope, permission: any Workspace reader. Response: `state: available | disabled | budget_exhausted | unavailable`, `consent: not_required | required | granted`, `reason` (coded), `observed_at_unix_ms`.
- The UI routes deterministic intents first and calls the assistant only when `state = available` and consent is satisfied. It never shows provider, model or cost details to business users.

## 3. Users, roles and sessions (erp4us#389)

**Decision:** "Who has access to this company and organization, with which role, and can I change it?"

- Proposal: `GET /v1/admin/users?cursor=&q=` (scoped, permission e.g. `identity.user.read`): `items[{actor_id, display_name, status: active|disabled, roles[], organizations[{tenant_id, organization_id}]}]`, `next_cursor`.
- Writes with explicit intent and revision: `POST /v1/admin/users` (create/invite), `POST /v1/admin/users/{actor_id}:deactivate`, `PUT /v1/admin/users/{actor_id}/roles` with `expected_revision`; `409` on revision conflict, `422` for an unknown role.
- `POST /v1/admin/users/{actor_id}/sessions:revoke`.
- Impersonation: `POST /v1/admin/impersonations` with `target_actor_id`, `reason`; response `impersonation_id`, `expires_at_unix_ms`, read-only scope. `/v1/session` then reports `impersonated_by` so the UI shows a persistent banner and exit. Denied for higher-privileged targets and the public demo.

## 4. Service accounts and API access (erp4us#390)

**Decision:** "Which machines and integrations can call ERP4US, since when, and with which scope?"

- Proposal: `GET /v1/admin/service-accounts` (scoped): `items[{id, name, scopes[], permissions[], created_at, expires_at, last_used_at|null, status}]`.
- `POST …` creates and returns the secret **once**; `POST …/{id}:rotate`, `POST …/{id}:revoke`. Self-escalation and cross-tenant grants are rejected with `403`.

## 5. MongoDB health and collections (erp4us#391)

**Decision:** "Is a database unhealthy or growing unexpectedly?" Platform operator only.

- Proposal: `GET /v1/admin/databases` (permission e.g. `platform.database.read`): `observed_at_unix_ms`, `server{state, version}`, `databases[{name, owner_service, size_bytes, collections[{name, documents, size_bytes, indexes[{name, keys}]}]}]`.
- Document view stays a separate, audited permission with redaction, bounded pages and allowlisted filters.

## 6. NATS and JetStream (erp4us#392)

**Decision:** "Is a message flow stuck, and where?"

- Proposal: `GET /v1/admin/messaging` (`platform.health.read` or a dedicated read permission): `observed_at_unix_ms`, `expires_at_unix_ms`, `server{state, version, connections}`, `streams[{name, subjects_count, messages, bytes, max_bytes|null, consumers[{durable, pending, ack_pending, redelivered, last_active_unix_ms|null}]}]`.
- Subject names only when they carry no business data; no payloads, no publish, replay or delete.

## 7. Runtime, versions and lifecycle (erp4us#122, #154, Platform #74)

**Decision:** "What is installed, is it running, and can I update or restart it safely?"

- Proposal: extend `GET /v1/admin/runtime` beyond the three observed services with `services[{id, state, image_digest, version, started_at_unix_ms}]`.
- `GET /v1/admin/releases`: `installed{version, manifest_digest}`, `available[{version, notes_url, compatible}]`, `checked_at_unix_ms`, `state: current|update_available|unknown`.
- Lifecycle operations as typed plans: `POST /v1/admin/operations:plan` with `{kind: restart|update|backup, target}` returns a plan with expiry; `POST /v1/admin/operations/{plan_id}:execute` with `confirm: true`; `GET /v1/admin/operations/{id}` for progress. No shell, image or Compose parameters.

## 8. Directories and names (erp4us#191, #458, #583)

- Company and organization names for every grant in `/v1/session` (already optional; needs configured owner projections in installations).
- Proposal: `GET /v1/admin/organizations` (scoped admin permission) listing companies and organizations the administrator manages, with membership counts.

## 9. Interfaces and observer (erp4us#191, #390)

- A reviewed same-origin route and Workspace permission for the existing Registry observer reads (`GET /v1/registry/observer`, `…/registration`).
- Proposal: `GET /v1/admin/integrations` listing installed connectors and APIs with `{id, kind, owner_service, version, state, last_success_unix_ms|null}`.

## 10. Search filters from prose (Registry Workspace gateway, erp4us#235, #248)

**Decision:** "Show me what I described" — the user types prose into the central search ("confirmed orders from Blue customers above 5,000 euros"); the connected model turns it into filters of the open list instead of a free-text answer. The UI shows the derived filters as removable chips and applies nothing the user cannot see.

- Proposal: a new mode of the existing `POST /v1/workspace/goals`: `{ "mode": "search_filters_v1", "text": "…", "target": "sales.orders", "facets": [{ "key": "status", "values": ["draft", "confirmed"] }, { "key": "customer", "kind": "partner" }, { "key": "sku", "kind": "article" }, { "key": "total", "kind": "amount", "operators": [">", "<"] }] }`. The UI sends only the facets the open page can apply.
- Response: `{ "filters": [{ "key": "status", "value": "confirmed" }, { "key": "customer", "query": "Blue" }], "unmatched": "above 5,000 euros", "source": "model" | "deterministic" }`. Values outside the offered facets are rejected by the gateway, not by the UI. `unmatched` lists the prose that could not become a filter, so the UI can say so instead of silently dropping it.
- Same error semantics as `assistant_v1` (`model_disabled`, `model_unavailable`, `model_budget`, …); the UI then falls back to the literal page search.
- List owners: add the facets the gateway may emit to their list reads, starting with `total_min`/`total_max` on the sales and purchase directories. Today the UI offers only filters the owners already support (status, customer, SKU, order reference, sort).

## 11. Service metadata, runtime inventory and update candidates (erp4us#617, Platform#243)

**Decision:** "Which version of each service runs, is it healthy, how much does it use, and is a compatible update available?" The Services & containers table and detail view already show these columns and say *Not reported* until an owner provides them. `GET /v1/admin/services` supplies rows, readiness and an optional version today.

- **Service metadata (SDK helper, Backend):** extend each `GET /v1/admin/services` row, or add `GET /v1/admin/services/{id}`, with `build: { git_sha, built_at_unix_ms | null }`, `started_at_unix_ms`, `api_versions: { rest: ["v1"], nats: ["v1"] }` and `sdk: [{ crate, version, git_revision }]` resolved from `Cargo.lock`. Unknown values are `null`; never derived from the latest SDK.
- **Runtime inventory (Platform observer):** per catalog `id`: `container: { state: running | exited | restarting | absent | unknown, started_at_unix_ms, restart_count, image: { reference, digest } }` and `resources: { cpu_percent, memory_bytes, memory_limit_bytes } | null`, with `observed_at_unix_ms`/`expires_at_unix_ms`. Use the same service `id` as the catalog so the UI can join rows without a list of its own.
- **Update candidates (Platform manifests):** `update: { state: current | available | unknown, candidate_version, candidate_digest, source }` only from trusted build/manifest evidence. The UI's *Update available* filter matches only `available`.
- **Product release:** expose the installed ERP4US release (`GET /v1/admin/release` or a field in the catalog response) so *About this Workspace* can show it next to the UI version.
- Permissions: reuse `platform.services.read` for metadata and inventory; lifecycle actions (#154) need their own grants and stay out of these reads.

## 12. Article cost and stock summary for the catalog (Master Data, Inventory, Procurement)

**Decision:** "Which Articles are in stock, which are on order, and what do they cost?" The Products catalog already shows, per visible row and only with the matching grant: available stock from `GET /v1/inventory/stock` (`inventory.warehouse-stock.directory.read`, summed over warehouses), pieces in issued purchase orders and the latest issued unit price from `GET /v1/procurement/purchase-orders?sku=` (`procurement.purchase-order.read`).

- **Cost (Master Data or a costing owner):** no contract defines a standard, average or calculated cost. Proposal: `GET /v1/articles/costs?sku=…` (up to 50 SKUs) with `{ sku, revision, cost: { amount, currency, basis: standard | moving_average | last_purchase, valid_from } | null }` behind a separate grant such as `master-data.article.cost.read`, so prices stay hidden from roles that may see stock.
- **Open purchase quantity (Procurement):** issued lines carry ordered pieces; received pieces are only available per material plan. Proposal: an `open_pieces` field per directory line (ordered minus received) so *On order* can show what is still expected instead of what was ordered.
- **Batch reads:** the catalog reads stock by SKU prefix and purchase orders per SKU (four at a time). A `sku=` list parameter (up to 50) on both reads would make one request per page.
