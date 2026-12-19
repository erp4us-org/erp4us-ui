# Coding in erp4us-ui

Read the [central engineering workflow](https://github.com/erp4us-org/erp4us/blob/7e7a9087fa5e802eca00b56fb8901b32452b312d/AGENTS.md), [frontend standard](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/docs/engineering/frontend.md), [Angular skill](.agents/skills/erp4us-angular/SKILL.md) and [UI patterns](README.md) before changes. Central requirements, architecture and RFCs remain in [erp4us](https://github.com/erp4us-org/erp4us); migration is tracked in [#190](https://github.com/erp4us-org/erp4us/issues/190).

Use the [ERP4US design guide and page patterns](docs/design/README.md) for new and changed screens. Explain necessary deviations and link running screenshots for material visual changes in the PR.

**Spartan first:** Before building or changing a UI component, check the [spartan/ui catalog](https://spartan.ng/components/), local Helm components in `libs/ui` and existing ERP4US compositions. Follow [Spartan first](docs/design/README.md#spartan-first) in implementation and review. Prefer reuse or composition. Migrate touched custom controls incrementally wherever a suitable Spartan equivalent exists; explain any necessary custom behavior in the existing PR.

Use [the mock-first sandbox](README.md#mock-first-ui-development) for local UI development and visual review. Extend its shared synthetic scenarios with the screens that need them. Review a first-time user's business journey and compare the running view with the approved SVG references. Use focused browser fixtures for presentation and interaction; use the relevant real owner and integration paths for changes in contracts, authorization, persistence or cross-owner behavior. Keep the existing CI gates.

Keep strict TypeScript and template typing, Signals, Reactive Forms, translated labels, accessibility and existing design tokens. Start with the actor's decision; UI must never grant authorization, invent evidence or perform an implicit write. Preserve direct navigation, verified scope and error/denied/stale distinctions. Use synthetic data, no credentials. Keep English project materials.

Keep verified company/organization selection at the start of the shared header, one global goal centered on the viewport, and personal settings and available account actions at the end. On narrow screens give the goal a centered second row before truncating controls or introducing overlap. Use neutral translated labels when the verified session has no names. Preserve direct routes, the existing light/dark palette, accent, density tokens and icons; the collapsed sidebar rail must keep translated accessible names and tooltips. Check long labels, narrow layouts and keyboard focus.

Keep the workspace status footer visible without covering page content. On phones it scrolls with the page after the content, keeping status and notifications reachable. Show only owner-backed status, warnings, counts and activity; distinguish unknown, unavailable, stale and denied. Never infer deployment metadata from the browser URL, or user notifications and jobs from broker diagnostics. When something is missing, say in plain words what the operator can do.

Fixed UI rules:

- One search only: the central search at the top. Pages have no search fields, find buttons or term inputs; a list page lends the central search its context (`PageSearch`).
- No links to issues, PRs or requirements in the software, and no "not available" placeholders: show only what works; when something is unavailable at runtime, say in plain words what the operator can do.
- One sidebar on the left: modules, and the active module's sub-areas below it as text entries. Sub-areas go there under their module, never as page tabs; tabs are only for 2–4 views of one record. Collapsed, the sidebar is an icon rail whose modules open their sub-areas in a popover (click, touch, keyboard); phones open the same tree from the Menu button in a drawer over the content (backdrop, Escape and navigation close it; focus returns to Menu).
- A slim breadcrumb bar (about 30 px) is fixed below the header with the full path, every part but the last a link; the page heading holds only title, subtitle and actions. On record pages the slim horizontal process bar (about 40 px) stays below it while the body scrolls; the vertical work steps scroll with the content. Sticky bars must not cover anchors or focus (scroll padding).
- Use icons for sidebar modules, the two process bars and action controls. Sub-areas, breadcrumbs and tabs are text only, optionally with a count. Keep running text and data cells free of decoration.
- One contextual primary action, outlined secondary actions and a three-dot disclosure for infrequent commands. Use the shared Lucide mapping in `src/action-icon.ts`. Keep translated labels; compact row actions may use just the symbol with a translated accessible name and tooltip.
- Each message has one place by reach: record state inline (plus a warning mark on its vertical step), system-wide in one slim banner below the header, your own action as a toast, events elsewhere or later as notifications that link to the record.

Follow the canonical [engineering and release stages](https://github.com/erp4us-org/erp4us/blob/7e7a9087fa5e802eca00b56fb8901b32452b312d/docs/engineering/release-stages.md). For each additional check, environment, approval or evidence requirement, record the concrete risk for the stage and decision and the smallest effective control in the existing PR or runbook. Reuse matching CI and digest-bound evidence when revisions, inputs, artifact digests/platforms, tested scope, trust context and freshness match. Keep production-only hardening off the Alpha critical path; required controls and unresolved risks for Alpha still block the affected decision.

User-visible changes get one line `Changelog: <one plain sentence>` in the PR body; the platform's release notes collect these lines.

Open a DCO-signed-off draft before costly integration. Run focused local checks from [README.md](README.md#standalone-local-checks) and use existing CI for the suites it covers. Preserve required pinned backend compatibility and actual HTTPS/OIDC evidence, including evidence for changed scope. Browser fixtures establish fixture behavior only. Report exact commands, outcomes, pending CI and remaining gaps. Preserve required CI, branch protection, legacy upstream gates and paths during staging, and separate explicit approval for publication, release and exposure. Follow [CONTRIBUTING.md](CONTRIBUTING.md).

Use the local [engineering](.agents/skills/erp4us-engineering/SKILL.md) and [code review](.agents/skills/erp4us-code-review/SKILL.md) skills for non-trivial changes, and [security](.agents/skills/erp4us-security/SKILL.md) and [testing](.agents/skills/erp4us-testing/SKILL.md) for the corresponding boundaries. Canonical engineering documents remain in the main repository; local checks and security reporting follow this repository.

## Product principles

[Manifest](https://github.com/erp4us-org/.github/blob/main/MANIFESTO.md) · [Vision](https://github.com/erp4us-org/.github/blob/main/VISION.md) · [English manifesto](https://github.com/erp4us-org/.github/blob/main/MANIFESTO.en.md) · [English vision](https://github.com/erp4us-org/.github/blob/main/VISION.en.md)

Start with the decision on the order. Can someone see which part is missing, verify the source and open the next permitted action without retyping an order number? Keep the direct route usable without AI.
