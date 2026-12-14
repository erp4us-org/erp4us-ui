# Administration workspace

The administration workspace serves two actors that the [Workspace RFC](https://github.com/erp4us-org/erp4us/issues/191) keeps separate:

- **Platform operators** decide whether the installation is healthy. When it is not, they decide which service, message flow or model capability needs attention. They hold verified `platform.*` permissions without a company scope.
- **AI administrators** review routing, capability status and budget for one company and organization. They hold scoped `registry.workspace-model.*` permissions.

A tenant permission never opens platform evidence, and a platform permission never grants business data. The UI only presents owner responses. Each owner checks its permission again on every request.

## Structure

`/administration` keeps the existing module, route and navigation entry. The page uses the shared `PageHeading` and the `PageTabs` component introduced for the warehouse workspace. See the [running browser evidence](ui-evidence/administration-workspace/README.md). Each area is a hidden panel with its own fragment, so direct links, Back/Forward and focus work like the warehouse sections:

| Area | Fragment | Evidence source | Permission |
| --- | --- | --- | --- |
| Overview | `#overview` | Summaries of the observations below and the application health table | per summary |
| Users & roles | `#users` | Verified `/v1/session`: actor, display name, platform and scoped administrative permissions | signed in |
| Companies & organizations | `#organizations` | Verified `/v1/session` grants with the same scope labels as the header | signed in |
| Services & containers | `#services` | `GET /v1/admin/application-health` and `GET /v1/admin/runtime` | `platform.health.read`, `platform.runtime.read` |
| AI & Models | `#models` | `GET /v1/admin/workspace-model-health`; link to `/administration/ai-models` | `platform.health.read`; scoped `registry.workspace-model.admin` |
| MongoDB | `#mongodb` | Master Data readiness only (ready means its database is reachable) | `platform.health.read` |
| NATS & JetStream | `#messaging` | JetStream stream and consumer counters and the Article Relay heartbeat from application health | `platform.health.read` |
| Interfaces | `#interfaces` | None available to the browser | — |
| Diagnostics & logs | `#logs` | `GET /v1/admin/diagnostic-logs` | `platform.logs.read` |
| Updates & maintenance | `#maintenance` | UI package version; existing restart, update and reset availability | `platform.service.restart` for the restart status |

Older evidence anchors such as `#probe-0`, `#application-health` and `#relay-heartbeat` open the area that contains them and focus the target. A service card's **View diagnostic logs** opens the logs area with the source filter.

The page appears with any platform diagnostics permission or the scoped model permission. Otherwise it explains that a platform permission is required. Every area is visible to a permitted actor, and each states whether evidence is available, denied or unknown. Hiding areas would suggest that a capability exists elsewhere.

## Evidence rules

- Show the owner's observation time. Present counters and container states only while the observation is current. A stale or failed read keeps its distinct label and shows no values.
- The **Application checks** summary counts only the reported probe results. **Container runtime** counts only a fresh runtime scan. No summary turns an unavailable read into zero.
- Numbers use the selected language's formatting. Byte counts keep the exact reported value next to the readable size.
- Unknown owner service identifiers stay visible verbatim. Reviewed identifiers get translated names (`master-data` → Master data).
- A scope or credential change aborts pending reads and clears observations, as before. Runtime polling is shared by the overview and the services area within one view.
- Each missing capability appears under **Not yet available** with the owner requirement. The list is maintained with [the backend gap register](administration-backend-gaps.md).

## Writes

The only owner writes are the existing **AI & Models** routing save (`PUT /v1/admin/workspace-models/policy`) and the bounded connection test. They stay on their reviewed page. The workspace adds no write, restart, update, backup or reset action. The restart preview remains disabled for the reasons in the [restart preview handoff](administration-restart-preview.md).

## Shared building blocks

The workspace reuses `PageHeading`, `PageTabs`, `ListPanel`, `StatusLabel`, `Feedback`, `TableScroll`, `.card`, `.workspace-table`, `.entity-details` and the design tokens. Feature-local components only compose these: the gap list, the overview tiles and the messaging tables. There is no list query, so `FilterBar` is not used; the bounded log window keeps its existing source filter.

## Rollback

Revert the UI change. The route, permissions and owner contracts are unchanged, and the change stores no data.
