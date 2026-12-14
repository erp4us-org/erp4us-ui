# Changelog

Component changes of the ERP4US Workspace UI (`erp4us-ui`). The UI uses [Semantic Versioning](https://semver.org/) in the `0.x.y` range:

- **Minor** (`0.x.0`) when a coherent functional work package is completed; before 1.0 a minor may also carry documented incompatible UI changes.
- **Patch** (`0.x.y`) for fixes.
- No bump for documentation-only changes or individual commits.

`package.json` and `package-lock.json` carry the same version. Tags and releases are created only by an explicit maintainer decision. The UI version is independent of the ERP4US product release, of service versions and of REST/NATS contract versions; the build commit is reported separately in the footer's *About this Workspace* view.

## 0.2.0 — not yet released

Pending review in #284, #285, #286 and #287.

- Administration workspace with owner-backed areas for overview, identity, tenants, services, AI models, MongoDB, NATS/JetStream, interfaces, diagnostics and maintenance (#284).
- One central search: page search with page filters, grouped live results, record preview, conversation with the assistant and a search-first start page (#287).
- Session restore after a reload through the identity provider (#286).
- Consistent page frames, contextual help and glossary terms, account menu with verified access summary, bookmarkable search keywords (#285, #287).
- Footer shows the UI version; *About this Workspace* shows build commit and build time when the build records them.
- Administration *Services & containers*: generic service table and detail view from `GET /v1/admin/services`; MongoDB and NATS views from `GET /v1/admin/databases` and `/nats`. Unreported values say so.
- Products catalog: available stock, quantity on order and last purchase price per Article, each only with its read grant.

## 0.1.0

Baseline version of the standalone Workspace UI repository (#279). Earlier changes are recorded in the pull request history.
