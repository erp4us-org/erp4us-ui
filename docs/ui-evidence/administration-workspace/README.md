# Administration workspace — running browser evidence

Chromium against the local playground: the Angular development server for this branch (based on `main` `22dd1d3`), real Keycloak sign-in as the synthetic local `admin` account, and the running Diagnostics, Registry and Master Data owners. No fixture responses are involved. The local account holds `platform.health.read`, `platform.runtime.read`, `platform.logs.read` and `platform.service.restart`, plus scoped `registry.workspace-model.admin` and `…policy.write` in its seventh company and organization. The local owners provide no company names, so the scope selector shows its neutral numbered labels.

| Running view | Viewport / theme / locale | What to check |
| --- | --- | --- |
| [Overview](overview-desktop-light.png) · [dark](overview-desktop-dark.png) | 1440 × 900 / light, dark / en | Tabs for all ten areas. Probe counts come from the actual report; the runtime tile shows **Runtime unknown — no usable scan** because the optional host observer is not running. |
| [Users & roles](users-desktop-light.png) | 1440 × 900 / light / en | Only the verified session: unnamed actor, exact account reference, administrative permissions and their scope. User directory, impersonation and service accounts link #389 and #390. |
| [Companies & organizations](organizations-desktop-light.png) | 1440 × 900 / light / en | The seven verified scopes with the header's labels, permission counts on demand and the selected scope. |
| [Services & containers](services-desktop-light.png) | 1440 × 900 / light / en | Probe readiness and runtime state side by side, with links to evidence and filtered logs. |
| [AI & Models](models-desktop-light.png) | 1440 × 900 / light / en | In the seventh scope: the entry to routing, status and budget, and a live capability check (chat usable, embedding not configured). |
| [MongoDB](mongodb-desktop-light.png) | 1440 × 900 / light / en | Master Data readiness is the only database evidence; everything else links #391. |
| [NATS & JetStream](messaging-desktop-light.png) · [dark](messaging-desktop-dark.png) | 1440 × 900 / light, dark / en | Stream counts, readable and exact byte size, three consumers, relay heartbeat. |
| [Interfaces](interfaces-desktop-light.png) | 1440 × 900 / light / en | No browser-facing owner interface; observer, service-account and catalog gaps are linked. |
| [Diagnostics & logs](logs-desktop-light.png) | 1440 × 900 / light / en | The owner reports **Diagnostic logs unknown — no usable source** for this playground. |
| [Updates & maintenance](maintenance-desktop-light.png) | 1440 × 900 / light / en | UI version, unavailable service versions, disabled restart preview with the restart grant, update and backup gaps. |
| [Overview](overview-mobile-dark-de.png) · [Users & roles](users-mobile-dark-de.png) · [Services](services-mobile-dark-de.png) | 390 × 844 / dark / de | Tabs wrap; the selected area scrolls into view; labels wrap and tables scroll horizontally with the shared hint. |

Populated runtime rows, log rows, stale and denied states, German number formats and axe checks are covered by the browser fixtures in `tests/administration-workspace.spec.ts`, `tests/diagnostics-preview.spec.ts` and `tests/model-capability-status.spec.ts`. Fixtures establish presentation and interaction only. The owners' authorization is covered by their own test suites and the existing live lanes.
