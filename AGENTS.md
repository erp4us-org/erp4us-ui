# Coding in erp4us-ui

Follow the [project rules](https://github.com/erp4us-org/erp4us/blob/main/AGENTS.md),
[contributor guide](CONTRIBUTING.md), [local frontend guidance](.agents/skills/erp4us-angular/SKILL.md)
and [Workspace patterns](docs/design/README.md). Work from the user's business decision.
Use **Article** and **Article no.** in English. Use the assistant first and keep direct
navigation usable without a model.

Keep strict TypeScript and template typing, Signals, Reactive Forms, translated labels, accessibility and existing design tokens. Start with the actor's decision; UI must never grant authorization, invent evidence or perform an implicit write. Preserve direct navigation, verified scope and error/denied/stale distinctions. Use synthetic data, no credentials. Keep English project materials.

Keep verified company/organization selection at the start of the shared header, the single search centered on the viewport, and personal settings and available account actions at the end. On narrow screens give the search a centered second row before truncating controls or introducing overlap. Use neutral translated labels when the verified session has no names. Preserve direct routes, the existing light/dark palette, accent, density tokens and icons; the collapsed sidebar rail must keep translated accessible names and tooltips. Check long labels, narrow layouts and keyboard focus.

Keep the workspace status footer visible without covering page content. Show only owner-backed status, warnings, counts and activity; distinguish unknown, unavailable, stale and denied. Never infer deployment metadata from the browser URL, or user notifications and jobs from broker diagnostics. When something is missing, say in plain words what the operator can do.

Fixed UI rules:

- One search only: the central search at the top. Pages have no search fields, find buttons or term inputs; a list page lends the central search its context (`PageSearch`).
- No links to issues, PRs or requirements in the software, and no "not available" placeholders: show only what works; when something is unavailable at runtime, say in plain words what the operator can do.
- One sidebar on the left: modules, and the active module's sub-areas below it as text entries. Sub-areas go there under their module, never as page tabs; tabs are only for 2–4 views of one record. Collapsed, the sidebar is an icon rail whose modules open their sub-areas in a popover (click, touch, keyboard); phones open the same tree from the Menu button in a drawer over the content (backdrop, Escape and navigation close it; focus returns to Menu).
- A slim breadcrumb bar (about 30 px) is fixed below the header with the full path, every part but the last a link; the page heading holds only title, subtitle and actions. On record pages the slim horizontal process bar (about 40 px) stays below it while the body scrolls; the work steps stay in view alongside the work on wide layouts and stack above it on narrow ones. Sticky bars must not cover anchors or focus (scroll padding).
- Icons only on the modules in the sidebar and in the two process bars; sub-areas, breadcrumbs and tabs are text only, optionally with a count.
- Each message has one place by reach: record state inline (plus a warning mark on its vertical step), system-wide in one slim banner below the header, your own action as a toast, events elsewhere or later as notifications that link to the record.

For visual changes, run `npm run start:mock` and try the task with synthetic data.
Post running screenshots in the PR at 1440×900 light and dark and 390×844 phone.
Check keyboard navigation and both languages. Wait for owner review; do not merge.
Use browser fixtures for interaction and the relevant service checks for changes to
permissions, contracts or persistence.

PRs include one line `Changelog: <one plain sentence>` in the PR body; the platform's release notes collect these lines.

Open a signed-off draft before costly integration. Run the
[focused local checks](README.md#standalone-local-checks) and report results and gaps.
Keep existing CI, pinned backend checks and branch protection. Fixture results do not
establish live compatibility or authorize a release.

Use the local [engineering](.agents/skills/erp4us-engineering/SKILL.md) and [code review](.agents/skills/erp4us-code-review/SKILL.md) skills for non-trivial changes, and [security](.agents/skills/erp4us-security/SKILL.md) and [testing](.agents/skills/erp4us-testing/SKILL.md) for the corresponding boundaries.
