# Administration: missing backend interfaces

This register lists the owner interfaces the [administration workspace](administration-workspace.md) needs but cannot use. It is based on Backend `09284b4` and Platform `1533bcb`. Concrete interface proposals for the owners are in [owner interface requests](owner-interface-requests.md). The UI shows each gap as **Unavailable** with the linked requirement and never substitutes values. Update the `OWNER_GAPS` list in `src/administration-gaps.ts` together with this file.

## Available today

| Owner interface | Permission | Used in |
| --- | --- | --- |
| Master Data `GET /v1/session` | signed in | Users & roles, Companies & organizations |
| Diagnostics `GET /v1/admin/application-health` | `platform.health.read` | Overview, Services, MongoDB (Master Data readiness), NATS & JetStream |
| Diagnostics `GET /v1/admin/runtime` | `platform.runtime.read` | Overview, Services |
| Diagnostics `GET /v1/admin/services` | `platform.services.read` | Services & containers (rows, readiness, optional version); falls back to application health |
| Diagnostics `GET /v1/admin/databases` | `platform.database.read` | MongoDB (server readiness and version, approved collection metadata) |
| Diagnostics `GET /v1/admin/nats` | `platform.nats.read` | NATS & JetStream (broker, stream, consumer counters) |
| Diagnostics `GET /v1/admin/diagnostic-logs` | `platform.logs.read` | Diagnostics & logs |
| Registry `GET /v1/admin/workspace-model-health` | `platform.health.read` | AI & Models capability status |
| Registry `/v1/admin/workspace-models` and `/policy` | scoped `registry.workspace-model.admin`, `…policy.write` | AI & Models page (`/administration/ai-models`) |

## Gaps

| Area | Missing owner interface | What the UI must not do instead | Requirement |
| --- | --- | --- | --- |
| Users & roles | List, create and deactivate users; assign roles and organization membership; revoke sessions; audited, separately permitted impersonation. | Call the Keycloak admin API from the browser, or read the operator identity policy file. | [erp4us #389](https://github.com/erp4us-org/erp4us/issues/389) |
| Users & roles, Interfaces | Service accounts and API credentials: create, rotate, revoke, expiry and last-use evidence. | Show or store credentials. | [erp4us #390](https://github.com/erp4us-org/erp4us/issues/390) |
| Companies & organizations | Tenant and organization directory, naming and membership beyond the caller's own grants. | Derive a directory from the session's grants. | [erp4us #191](https://github.com/erp4us-org/erp4us/issues/191), [#389](https://github.com/erp4us-org/erp4us/issues/389) |
| Services & containers | Container state for every catalog service, image digest, build commit, CPU, memory, uptime, restarts, SDK crate versions and Git revisions, supported REST/NATS versions, compatible update candidates. See [owner interface requests §11](owner-interface-requests.md#11-service-metadata-runtime-inventory-and-update-candidates-erp4us617-platform243). | Infer containers from probes or URLs, or update availability from version numbers. | [erp4us #122](https://github.com/erp4us-org/erp4us/issues/122), [#154](https://github.com/erp4us-org/erp4us/issues/154), [#617](https://github.com/erp4us-org/erp4us/issues/617), [Platform #243](https://github.com/erp4us-org/erp4us-platform/issues/243) |
| AI & Models | Latency, error rates, token usage, agent activity and approval history; provider credential and endpoint management. | Estimate telemetry or cost. | [erp4us #191](https://github.com/erp4us-org/erp4us/issues/191), [Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81) |
| MongoDB | Bounded, redacted document view (proposed by the owner as a separate grant). | Connect the browser to a database or treat other services' readiness as database health. | [erp4us #391](https://github.com/erp4us-org/erp4us/issues/391) |
| NATS & JetStream | Connections, traffic rates, quarantine and correlation-ID history (reported as `unobserved` by the owner). | Open a NATS monitoring port or publish, replay or delete messages. | [erp4us #392](https://github.com/erp4us-org/erp4us/issues/392) |
| Interfaces | Registry observer registration reads (`/v1/registry/observer…`) exist, but no reviewed same-origin route or Workspace grant. An API and connector catalog does not exist. | Add a proxy route without owner review. | [erp4us #191](https://github.com/erp4us-org/erp4us/issues/191), [#390](https://github.com/erp4us-org/erp4us/issues/390) |
| Diagnostics & logs | Raw or longer log history, logs for other services, correlated traces. Only four reviewed event codes from two services are available. | Render unreviewed log text. | [erp4us #122](https://github.com/erp4us-org/erp4us/issues/122), [#191](https://github.com/erp4us-org/erp4us/issues/191) |
| Updates & maintenance | Deployed service versions, update candidates and progress, backup and restore, demonstrator reset. `erpctl` provides these only on the host. The restart preview needs a reviewed private route and actor-bound deployment (see [restart handoff](administration-restart-preview.md)). | Accept shell, image or Compose parameters, or read deployment metadata from the browser URL. | [erp4us #154](https://github.com/erp4us-org/erp4us/issues/154), [#324](https://github.com/erp4us-org/erp4us/issues/324), [Platform #74](https://github.com/erp4us-org/erp4us-platform/issues/74) |
